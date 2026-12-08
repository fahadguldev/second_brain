import logging
import random
import time
from collections import deque
from dataclasses import dataclass, field
from enum import Enum
from threading import Lock
from typing import Any, Callable, Iterable, Iterator, Optional, Sequence, TypeVar

from google import genai as genai_lib

from src.config import settings

T = TypeVar("T")
logger = logging.getLogger(__name__)


class ErrorKind(Enum):
    AUTH = "auth error"
    RATE_LIMIT = "rate limited"
    OVERLOADED = "overloaded"
    TIMEOUT = "timed out"
    NOT_FOUND = "model not found"
    OTHER = "error"


def classify_error(exc: BaseException) -> ErrorKind:
    code = getattr(exc, "code", None)
    text = str(exc)
    if code in (401, 403) or "UNAUTHENTICATED" in text or "PERMISSION_DENIED" in text:
        return ErrorKind.AUTH
    if code == 429 or "RESOURCE_EXHAUSTED" in text:
        return ErrorKind.RATE_LIMIT
    if code == 404 or "NOT_FOUND" in text:
        return ErrorKind.NOT_FOUND
    if isinstance(code, int) and 500 <= code < 600 or "UNAVAILABLE" in text:
        return ErrorKind.OVERLOADED
    if isinstance(exc, TimeoutError) or "timed out" in text.lower() or "Timeout" in type(exc).__name__:
        return ErrorKind.TIMEOUT
    return ErrorKind.OTHER


def _short(exc: BaseException) -> str:
    code = getattr(exc, "code", None)
    status = getattr(exc, "status", None)
    if code:
        return f"{code} {status or ''}".strip()
    return f"{type(exc).__name__}: {str(exc)[:120]}"


@dataclass
class KeyState:
    api_key: str
    minute_calls: deque[float] = field(default_factory=deque)
    day_calls: deque[float] = field(default_factory=deque)
    cooldown_until: float = 0.0


class GeminiKeyManager:
    def __init__(self) -> None:
        unique_keys = list(dict.fromkeys(settings.GEMINI_API_KEYS))
        self._states = [KeyState(api_key=key) for key in unique_keys]
        self._clients: dict[str, genai_lib.Client] = {}
        self._lock = Lock()
        self._next_index = 0

    def _client_for(self, api_key: str) -> genai_lib.Client:
        client = self._clients.get(api_key)
        if client is None:
            client = genai_lib.Client(api_key=api_key)
            self._clients[api_key] = client
        return client

    def _prune(self, state: KeyState, now: float) -> None:
        minute_cutoff = now - 60
        day_cutoff = now - 86400

        while state.minute_calls and state.minute_calls[0] < minute_cutoff:
            state.minute_calls.popleft()
        while state.day_calls and state.day_calls[0] < day_cutoff:
            state.day_calls.popleft()

    def _reserve_key(self) -> tuple[KeyState, genai_lib.Client]:
        with self._lock:
            now = time.time()
            key_count = len(self._states)

            for offset in range(key_count):
                index = (self._next_index + offset) % key_count
                state = self._states[index]
                self._prune(state, now)

                if state.cooldown_until > now:
                    continue
                if len(state.minute_calls) >= settings.RATE_LIMIT_PER_MIN:
                    continue
                if len(state.day_calls) >= settings.RATE_LIMIT_PER_DAY:
                    continue

                state.minute_calls.append(now)
                state.day_calls.append(now)
                self._next_index = (index + 1) % key_count
                return state, self._client_for(state.api_key)

        raise RuntimeError("All Gemini API keys are rate limited or cooling down.")

    def _cool_down(self, state: KeyState, seconds: float) -> None:
        with self._lock:
            state.cooldown_until = time.time() + seconds

    def _execute(
        self,
        operation: Callable[..., Any],
        models: Optional[Sequence[str]],
        stream: bool,
    ) -> Iterator[Any]:
        """Run ``operation`` with key rotation and model fallback.

        Failure handling depends on *why* a call failed:

        - 429 / auth errors are tied to one API key: cool that key down and
          try another key.
        - 503 / 5xx ("model is experiencing high demand") and timeouts are
          capacity problems of the *model*. Every key hits the same overloaded
          model, so rotating keys only burns the pool and adds latency. Retry
          once with backoff, then fall back to the next model.
        - 404 (model not found): go to the next model.
        - Anything else (e.g. 400 bad request) is raised immediately.

        Streams are only retried while nothing has been yielded yet.
        """
        if not self._states:
            raise RuntimeError(
                "Gemini is not configured. Set GEMINI_API_KEY or GEMINI_API_KEY_1..5."
            )
        targets: Sequence[Optional[str]] = list(models) if models else [None]
        errors: list[str] = []
        max_key_attempts = max(1, min(settings.GEMINI_MAX_KEY_ATTEMPTS, len(self._states)))

        for position, model in enumerate(targets):
            key_failures = 0
            overload_retries = 0
            label = model or "default"
            while True:
                state, client = self._reserve_key()
                emitted = False
                try:
                    result = operation(client, model) if model else operation(client)
                    if stream:
                        for chunk in result:
                            emitted = True
                            yield chunk
                    else:
                        yield result
                    if position > 0:
                        logger.info("Gemini answered with fallback model %s", model)
                    return
                except Exception as exc:
                    if emitted:
                        raise
                    kind = classify_error(exc)
                    errors.append(f"{label}: {_short(exc)}")

                    if kind in (ErrorKind.AUTH, ErrorKind.RATE_LIMIT):
                        self._cool_down(state, 86400 if kind is ErrorKind.AUTH else 60)
                        key_failures += 1
                        if key_failures < max_key_attempts:
                            logger.warning("Gemini key %s on %s; trying another key.", kind.value, label)
                            continue
                        break

                    if kind is ErrorKind.OVERLOADED and overload_retries < settings.GEMINI_OVERLOAD_RETRIES:
                        overload_retries += 1
                        delay = 0.6 * (2 ** (overload_retries - 1)) + random.uniform(0, 0.4)
                        logger.warning("Gemini %s is overloaded (503); retrying in %.1fs.", label, delay)
                        time.sleep(delay)
                        continue

                    if kind in (ErrorKind.OVERLOADED, ErrorKind.TIMEOUT, ErrorKind.NOT_FOUND):
                        if position + 1 < len(targets):
                            logger.warning(
                                "Gemini %s failed (%s); falling back to %s.",
                                label, kind.value, targets[position + 1],
                            )
                        break

                    raise

        raise RuntimeError(f"All Gemini attempts failed: {' | '.join(errors)}")

    def run(
        self,
        operation: Callable[..., T],
        models: Optional[Sequence[str]] = None,
    ) -> T:
        """Call ``operation(client)``, or ``operation(client, model)`` when
        ``models`` is given, with retries and model fallback."""
        return next(self._execute(operation, models, stream=False))

    def stream(
        self,
        operation: Callable[..., Iterable[T]],
        models: Optional[Sequence[str]] = None,
    ) -> Iterator[T]:
        """Streaming variant of :meth:`run`. Retries only before the first chunk."""
        yield from self._execute(operation, models, stream=True)


gemini_key_manager = GeminiKeyManager()
