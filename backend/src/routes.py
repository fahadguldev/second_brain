import json
import logging
import threading
import time
from collections import defaultdict, deque
from datetime import datetime
from typing import Any, Deque, Dict, List, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.admin_auth import AdminUser, require_admin
from src.chat_database import Conversation, Message, User, get_db, utcnow
from src.chat_service import get_current_user, owned_conversation, serialize_message
from src.config import settings
from src.database import ensure_collection
from src.llm import GenerationError
from src.message_queue import message_queue
from src.rag import generate_answer, generate_answer_stream
from fastapi import File, Form, UploadFile
from src.voice_service import (
    get_voice_status,
    get_audio_media_type,
    synthesize_speech,
    synthesize_speech_stream,
    clone_voice,
    VoiceConfigurationError,
    VoiceServiceError,
)
import src.elevenlabs_service as elevenlabs_svc

router = APIRouter(prefix="/api", tags=["second-brain"])
logger = logging.getLogger("second_brain.routes")

# Public TTS limits: keep anyone from draining the ElevenLabs credits.
TTS_MAX_CHARS = 5_000
TTS_RATE_LIMIT = 60          # requests ...
TTS_RATE_WINDOW = 60.0       # ... per this many seconds, per client IP
_tts_hits: Dict[str, Deque[float]] = defaultdict(deque)
_tts_hits_lock = threading.Lock()


def _client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def tts_rate_limit(request: Request) -> None:
    """Best-effort per-IP limit. In-memory, so on serverless it is per instance;
    use a shared store (e.g. Redis/Upstash) for a hard global limit."""
    ip = _client_ip(request)
    now = time.monotonic()
    with _tts_hits_lock:
        hits = _tts_hits[ip]
        while hits and now - hits[0] > TTS_RATE_WINDOW:
            hits.popleft()
        if len(hits) >= TTS_RATE_LIMIT:
            raise HTTPException(status_code=429, detail="Too many speech requests, slow down")
        hits.append(now)
        if len(_tts_hits) > 10_000:  # drop idle clients so memory stays bounded
            for key in [k for k, v in _tts_hits.items() if not v]:
                del _tts_hits[key]


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=10_000)
    top_k: int = Field(default=5, ge=1, le=20)
    filter_dict: Optional[dict] = None
    conversation_id: Optional[str] = None


class AskResponse(BaseModel):
    answer: str
    sources: List[Dict[str, Any]]
    latency: float
    top_k: int
    model: str
    embedding_model: str
    conversation_id: str
    user_message_id: str
    assistant_message_id: str


class ConversationResponse(BaseModel):
    id: str
    title: str
    created_at: datetime
    updated_at: datetime


class MessageResponse(BaseModel):
    id: str
    role: str
    text: str
    created_at: datetime
    info: Optional[Dict[str, Any]] = None


class HealthResponse(BaseModel):
    status: str
    qdrant: str
    embedding_model: str
    generation_model: str
    hybrid_search: Optional[bool] = None


@router.on_event("startup")
def startup_event():
    ensure_collection(vector_size=settings.EMBEDDING_DIMENSION)


@router.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    from src.database import _get_client
    qdrant_status = "connected"
    try:
        client = _get_client()
        if client is None:
            raise RuntimeError("Qdrant unavailable")
        client.get_collection(collection_name=settings.QDRANT_COLLECTION)
    except Exception:
        qdrant_status = "error"
    return HealthResponse(
        status="ok" if qdrant_status == "connected" else "degraded",
        qdrant=qdrant_status,
        embedding_model=settings.EMBEDDING_MODEL,
        generation_model=settings.GENERATION_MODEL,
        hybrid_search=settings.RAG_HYBRID_SEARCH,
    )


@router.get("/conversations", response_model=List[ConversationResponse])
def list_conversations(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(
        select(Conversation).where(Conversation.user_id == user.id)
        .order_by(Conversation.updated_at.desc())
    ).all()


@router.post("/conversations", response_model=ConversationResponse, status_code=201)
def create_conversation(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    conversation = Conversation(id=str(uuid4()), user_id=user.id)
    db.add(conversation)
    db.commit()
    return conversation


@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
def conversation_messages(
    conversation_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    conversation = owned_conversation(db, conversation_id, user.id)
    return [serialize_message(message) for message in conversation.messages]


@router.post("/ask", response_model=AskResponse)
def ask_question(
    req: AskRequest,
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
) -> AskResponse:
    if req.conversation_id:
        conversation = owned_conversation(db, req.conversation_id, user.id)
    else:
        conversation = Conversation(id=str(uuid4()), user_id=user.id)
        db.add(conversation)

    previous_messages = [
        {"role": message.role, "content": message.content}
        for message in conversation.messages[-10:]
    ]
    user_message = Message(id=str(uuid4()), conversation=conversation, role="user", content=req.question)
    db.add(user_message)
    if not previous_messages:
        conversation.title = req.question.strip()[:80]
    conversation.updated_at = utcnow()
    db.commit()

    try:
        result = generate_answer(
            question=req.question, top_k=req.top_k, filter_dict=req.filter_dict,
            conversation_history=previous_messages,
        )
    except GenerationError as exc:
        logger.exception("Answer generation failed")
        raise HTTPException(status_code=502, detail="Could not generate an answer right now") from exc
    assistant_message = Message(
        id=str(uuid4()), conversation_id=conversation.id, role="assistant",
        content=result["answer"], model=result["model"], embedding_model=result["embedding_model"],
        latency=result["latency"], sources=result["sources"],
    )
    db.add(assistant_message)
    conversation.updated_at = utcnow()
    db.commit()

    return AskResponse(
        answer=result["answer"], sources=result["sources"], latency=result["latency"],
        top_k=req.top_k, model=result["model"], embedding_model=result["embedding_model"],
        conversation_id=conversation.id,
        user_message_id=user_message.id, assistant_message_id=assistant_message.id,
    )


@router.post("/ask/stream")
def ask_question_stream(
    req: AskRequest,
    response: Response,
    user: User = Depends(get_current_user),
) -> StreamingResponse:
    # 1. Resolve history from the in-memory cache (DB only on a cache miss)
    conversation_id = req.conversation_id or str(uuid4())
    previous_messages = message_queue.get_conversation_history(
        req.conversation_id, user_id=user.id, limit=10,
    )
    if previous_messages is None:
        raise HTTPException(status_code=404, detail="Conversation not found")
    user_message_id = str(uuid4())
    assistant_message_id = str(uuid4())

    try:
        result = generate_answer_stream(
            question=req.question,
            top_k=req.top_k,
            filter_dict=req.filter_dict,
            conversation_history=previous_messages,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail="Could not prepare response") from exc

    user_id = user.id
    user_question = req.question

    def events():
        # Stream starts immediately: 0ms database overhead
        yield json.dumps({
            "type": "metadata",
            "sources": result["sources"],
            "latency": result["latency"],
            "model": result["model"],
            "embedding_model": result["embedding_model"],
        }) + "\n"

        answer_parts: list[str] = []
        try:
            for text in result["stream"]:
                answer_parts.append(text)
                yield json.dumps({"type": "delta", "text": text}) + "\n"

            full_answer = "".join(answer_parts)

            # Asynchronously enqueue for batch persistence in background (0ms blocking!)
            message_queue.enqueue(
                user_id=user_id,
                conversation_id=conversation_id,
                user_message_id=user_message_id,
                question=user_question,
                assistant_message_id=assistant_message_id,
                answer=full_answer,
                model=result["model"],
                embedding_model=result["embedding_model"],
                latency=result["latency"],
                sources=result["sources"],
            )

            yield json.dumps({
                "type": "done",
                "conversation_id": conversation_id,
                "user_message_id": user_message_id,
                "assistant_message_id": assistant_message_id,
            }) + "\n"
        except Exception:
            logger.exception("Streaming answer failed")
            yield json.dumps({
                "type": "error",
                "message": "Response generation was interrupted.",
            }) + "\n"
            return

        # The client already has the full answer and the "done" event; saving here,
        # before the response closes, keeps the serverless function alive until the
        # write finishes, so messages are not lost when the instance is frozen.
        try:
            message_queue.flush_now()
        except Exception:
            logger.exception("Could not persist streamed messages")

    stream_response = StreamingResponse(
        events(), media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
    for k, v in response.headers.items():
        if k.lower() not in ("content-type", "content-length"):
            stream_response.headers[k] = v
    for header_name, header_value in response.raw_headers:
        if header_name.lower() == b"set-cookie":
            stream_response.raw_headers.append((header_name, header_value))
    return stream_response


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=TTS_MAX_CHARS)
    voice_id: Optional[str] = Field(default=None, max_length=128)
    speed: Optional[float] = Field(default=None, ge=0.5, le=2.0)
    provider: Optional[str] = Field(default=None, max_length=32)
    model_id: Optional[str] = Field(default=None, max_length=64)


class VoiceStatusResponse(BaseModel):
    provider: str = "elevenlabs"
    configured: bool
    voice_id: Optional[str] = None
    model_id: Optional[str] = None
    speed: float = 1.0
    has_user_id: bool = False
    available_providers: List[str] = Field(default_factory=list)
    key_pool: Dict[str, Any] = Field(default_factory=dict)


class VoiceCloneResponse(BaseModel):
    success: bool
    voice_id: Optional[str]
    name: str
    gender: Optional[str] = None
    language: Optional[str] = None
    description: Optional[str] = None
    provider: Optional[str] = "elevenlabs"


@router.get("/voice/status", response_model=VoiceStatusResponse)
def voice_status() -> VoiceStatusResponse:
    return VoiceStatusResponse(**get_voice_status())


@router.get("/tts/status", response_model=VoiceStatusResponse)
def tts_status() -> VoiceStatusResponse:
    return VoiceStatusResponse(**get_voice_status())


@router.get("/voice/voices")
async def get_voices_list(_admin: AdminUser = Depends(require_admin)):
    """Fetch available voices on the ElevenLabs account (admin only)."""
    try:
        voices = await elevenlabs_svc.list_voices()
        return {"provider": "elevenlabs", "voices": voices}
    except Exception as exc:
        logger.exception("Failed to fetch voices")
        raise HTTPException(status_code=500, detail="Failed to fetch voices") from exc


@router.post("/tts", dependencies=[Depends(tts_rate_limit)])
async def generate_speech(req: TTSRequest):
    try:
        audio_bytes = await synthesize_speech(
            req.text,
            voice_id=req.voice_id,
            speed=req.speed,
            provider=req.provider,
            model_id=req.model_id,
        )
        media_type = get_audio_media_type(req.provider)
        ext = "mp3" if "mpeg" in media_type else "wav"
        return Response(
            content=audio_bytes,
            media_type=media_type,
            headers={
                "Content-Disposition": f'inline; filename="speech.{ext}"',
                "Cache-Control": "public, max-age=86400",
            },
        )
    except VoiceConfigurationError as exc:
        logger.error("TTS not configured: %s", exc)
        raise HTTPException(status_code=503, detail="Voice is not available right now") from exc
    except VoiceServiceError as exc:
        logger.error("TTS failed: %s", exc)
        raise HTTPException(status_code=exc.status_code, detail="Speech generation failed") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("TTS failed")
        raise HTTPException(status_code=500, detail="Speech generation failed") from exc


@router.post("/tts/stream", dependencies=[Depends(tts_rate_limit)])
async def stream_speech(req: TTSRequest):
    audio_stream = synthesize_speech_stream(
        req.text,
        voice_id=req.voice_id,
        speed=req.speed,
        provider=req.provider,
        model_id=req.model_id,
    )
    # Pull the first chunk before answering: errors from a generator only surface
    # once it runs, which would otherwise be after a 200 status was already sent.
    try:
        first_chunk = await audio_stream.__anext__()
    except StopAsyncIteration:
        first_chunk = b""
    except VoiceConfigurationError as exc:
        logger.error("TTS not configured: %s", exc)
        raise HTTPException(status_code=503, detail="Voice is not available right now") from exc
    except VoiceServiceError as exc:
        logger.error("TTS stream failed: %s", exc)
        raise HTTPException(status_code=exc.status_code, detail="Speech generation failed") from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("TTS stream failed")
        raise HTTPException(status_code=500, detail="Speech generation failed") from exc

    async def body():
        if first_chunk:
            yield first_chunk
        try:
            async for chunk in audio_stream:
                yield chunk
        except Exception:
            # Headers are already sent; all we can do is end the stream and log it.
            logger.exception("TTS stream interrupted")

    return StreamingResponse(
        body(),
        media_type=get_audio_media_type(req.provider),
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/voice/clone", response_model=VoiceCloneResponse)
async def clone_voice_endpoint(
    audio: UploadFile = File(...),
    name: str = Form(...),
    gender: str = Form(default="Male"),
    language: str = Form(default="en"),
    provider: Optional[str] = Form(default=None),
    _admin: AdminUser = Depends(require_admin),
):
    """
    Clone a voice from an audio sample via ElevenLabs (admin only).
    """
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file provided.")
    try:
        result = await clone_voice(
            audio_bytes=audio_bytes,
            name=name,
            gender=gender,
            language=language,
            filename=audio.filename or "sample.wav",
            provider=provider,
        )
        return VoiceCloneResponse(**result)
    except VoiceConfigurationError as exc:
        logger.error("Voice clone not configured: %s", exc)
        raise HTTPException(status_code=503, detail="Voice is not available right now") from exc
    except VoiceServiceError as exc:
        logger.error("Voice cloning failed: %s", exc)
        raise HTTPException(status_code=exc.status_code, detail="Voice cloning failed") from exc
    except Exception as exc:
        logger.exception("Voice cloning failed")
        raise HTTPException(status_code=500, detail="Voice cloning failed") from exc
