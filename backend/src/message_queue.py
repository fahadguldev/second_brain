import atexit
import logging
import threading
from collections import OrderedDict
from queue import Empty, Queue
from typing import Any, Dict, List, Optional

from src.chat_database import Conversation, Message, SessionLocal, User, utcnow

logger = logging.getLogger(__name__)

# Max conversations to keep in fast in-memory LRU cache
MAX_CONV_CACHE = 200

# Flush interval in seconds (batches writes every 60 seconds)
BATCH_FLUSH_INTERVAL = 60.0

# A record that fails this many times on its own is dropped (logged), not retried forever
MAX_ATTEMPTS = 3


class MessageQueueManager:
    """Decouples streaming from Supabase persistence.
    
    Streams yield tokens in real-time with zero database blocking.
    Writes are enqueued in-memory and flushed to Supabase in batches by a background worker.
    """

    def __init__(self) -> None:
        self._queue: Queue[Dict[str, Any]] = Queue()
        self._cache: OrderedDict[str, List[Dict[str, str]]] = OrderedDict()
        # conversation_id -> owning user_id, for conversations seen by this process
        self._owners: Dict[str, str] = {}
        self._cache_lock = threading.Lock()
        self._flush_lock = threading.Lock()
        self._stop_event = threading.Event()
        self._worker_thread = threading.Thread(
            target=self._batch_worker, name="SupabaseBatchWorker", daemon=True
        )
        self._worker_thread.start()
        atexit.register(self.shutdown)

    def _evict_if_needed(self) -> None:
        """Caller must hold _cache_lock."""
        while len(self._cache) > MAX_CONV_CACHE:
            evicted_id, _ = self._cache.popitem(last=False)
            self._owners.pop(evicted_id, None)

    def get_conversation_history(
        self, conversation_id: Optional[str], user_id: str, limit: int = 10
    ) -> Optional[List[Dict[str, str]]]:
        """Retrieve recent conversation history from memory cache in sub-millisecond time.
        Falls back to database only on initial cache miss.

        Returns None if the conversation exists but belongs to a different user.
        """
        if not conversation_id:
            return []

        with self._cache_lock:
            owner = self._owners.get(conversation_id)
            if owner is not None and owner != user_id:
                return None
            if conversation_id in self._cache:
                self._cache.move_to_end(conversation_id)
                return self._cache[conversation_id][-limit:]

        # Cache miss: load once from DB and warm the in-memory cache
        history: List[Dict[str, str]] = []
        db = SessionLocal()
        try:
            conv = db.get(Conversation, conversation_id)
            if conv is not None:
                if conv.user_id != user_id:
                    return None
                full = [{"role": msg.role, "content": msg.content} for msg in conv.messages]
                history = full[-limit:]
                with self._cache_lock:
                    self._owners[conversation_id] = conv.user_id
                    self._cache[conversation_id] = full
                    self._evict_if_needed()
        except Exception as exc:
            logger.warning("Could not warm conversation cache from DB: %s", exc)
        finally:
            db.close()

        return history

    def enqueue(
        self,
        user_id: str,
        conversation_id: str,
        user_message_id: str,
        question: str,
        assistant_message_id: str,
        answer: str,
        model: Optional[str] = None,
        embedding_model: Optional[str] = None,
        latency: Optional[float] = None,
        sources: Optional[List[Any]] = None,
    ) -> None:
        """Enqueue message pair instantly into memory (0ms blocking).
        Updates the local LRU cache so subsequent streaming turns have instant context.
        """
        # 1. Update in-memory cache immediately
        with self._cache_lock:
            self._owners.setdefault(conversation_id, user_id)
            if conversation_id not in self._cache:
                self._cache[conversation_id] = []
            self._cache[conversation_id].append({"role": "user", "content": question})
            self._cache[conversation_id].append({"role": "assistant", "content": answer})
            self._cache.move_to_end(conversation_id)
            self._evict_if_needed()

        # 2. Put into thread-safe batch queue for background persistence
        record = {
            "user_id": user_id,
            "conversation_id": conversation_id,
            "user_message_id": user_message_id,
            "question": question,
            "assistant_message_id": assistant_message_id,
            "answer": answer,
            "model": model,
            "embedding_model": embedding_model,
            "latency": latency,
            "sources": sources or [],
            "created_at": utcnow(),
            "attempts": 0,
        }
        self._queue.put(record)

    def flush_now(self) -> None:
        """Persist everything queued so far, synchronously.

        Call this before a request finishes: on serverless hosts (Vercel) the process
        can be frozen or killed right after the response, so the periodic background
        worker alone would lose messages.
        """
        self._flush_batch()

    def _batch_worker(self) -> None:
        """Background daemon thread that commits queued messages to Supabase in batches."""
        while not self._stop_event.is_set():
            # Wait up to BATCH_FLUSH_INTERVAL or wake if items are ready
            self._stop_event.wait(timeout=BATCH_FLUSH_INTERVAL)
            self._flush_batch()

    @staticmethod
    def _write_item(db, item: Dict[str, Any]) -> None:
        user_id = item["user_id"]
        conv_id = item["conversation_id"]

        # Ensure user exists
        if not db.get(User, user_id):
            db.add(User(id=user_id, last_seen_at=utcnow()))

        # Ensure conversation exists and belongs to this user
        conv = db.get(Conversation, conv_id)
        if not conv:
            title = item["question"].strip()[:80] or "New conversation"
            db.add(Conversation(
                id=conv_id,
                user_id=user_id,
                title=title,
                created_at=item["created_at"],
                updated_at=utcnow(),
            ))
        elif conv.user_id != user_id:
            raise PermissionError(f"conversation {conv_id[:8]} belongs to another user")
        else:
            conv.updated_at = utcnow()

        db.add(Message(
            id=item["user_message_id"],
            conversation_id=conv_id,
            role="user",
            content=item["question"],
            created_at=item["created_at"],
        ))
        db.add(Message(
            id=item["assistant_message_id"],
            conversation_id=conv_id,
            role="assistant",
            content=item["answer"],
            model=item["model"],
            embedding_model=item["embedding_model"],
            latency=item["latency"],
            sources=item["sources"],
            created_at=item["created_at"],
        ))
        # Flush per item so a conversation created earlier in this batch is
        # visible to db.get() for later items in the same batch.
        db.flush()

    def _flush_batch(self) -> None:
        """Drains pending records from the queue and writes them in a single DB transaction.

        If the batch fails, each record is retried in its own transaction so one bad
        record cannot block the rest. A record that keeps failing is dropped after
        MAX_ATTEMPTS instead of being retried forever.
        """
        with self._flush_lock:
            items: List[Dict[str, Any]] = []
            while True:
                try:
                    items.append(self._queue.get_nowait())
                except Empty:
                    break

            if not items:
                return

            db = SessionLocal()
            try:
                for item in items:
                    self._write_item(db, item)
                db.commit()
                logger.info("Synced %d messages to the database.", len(items) * 2)
                return
            except Exception as exc:
                db.rollback()
                logger.warning("Batch write failed (%s); retrying records one by one.", exc)
            finally:
                db.close()

            for item in items:
                db = SessionLocal()
                try:
                    self._write_item(db, item)
                    db.commit()
                except PermissionError as exc:
                    db.rollback()
                    logger.error("Dropping message pair: %s", exc)
                except Exception as exc:
                    db.rollback()
                    item["attempts"] = item.get("attempts", 0) + 1
                    if item["attempts"] >= MAX_ATTEMPTS:
                        logger.error(
                            "Dropping message pair %s after %d failed attempts: %s",
                            item["assistant_message_id"][:8], item["attempts"], exc,
                        )
                    else:
                        self._queue.put(item)
                finally:
                    db.close()

    def shutdown(self) -> None:
        """Flush any remaining items on shutdown."""
        self._stop_event.set()
        self._flush_batch()


# Global singleton instance
message_queue = MessageQueueManager()
