from uuid import UUID, uuid4

from fastapi import Cookie, Depends, Header, HTTPException, Response
from itsdangerous import BadSignature, URLSafeSerializer
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.chat_database import Conversation, Message, User, get_db, utcnow
from src.config import settings

COOKIE_NAME = "second_brain_visitor"
serializer = URLSafeSerializer(settings.SESSION_SECRET, salt="anonymous-visitor")


def _load_signed_id(token: str | None) -> str | None:
    if not token:
        return None
    try:
        return str(UUID(serializer.loads(token.strip())))
    except (BadSignature, ValueError, TypeError):
        return None


def _read_visitor_id(cookie: str | None, header: str | None = None) -> str | None:
    # Both the header and the cookie carry a *signed* token, so a client cannot
    # claim another visitor's id by sending a raw UUID.
    return _load_signed_id(header) or _load_signed_id(cookie)


_known_users: set[str] = set()


def get_current_user(
    response: Response,
    visitor_cookie: str | None = Cookie(default=None, alias=COOKIE_NAME),
    visitor_header: str | None = Header(default=None, alias="X-Visitor-Id"),
    db: Session = Depends(get_db),
) -> User:
    existing_id = _read_visitor_id(visitor_cookie, visitor_header)
    user_id = existing_id or str(uuid4())
    
    signed_id = serializer.dumps(user_id)
    response.headers["X-Visitor-Id"] = signed_id
    if existing_id != user_id:
        response.set_cookie(
            COOKIE_NAME, signed_id, max_age=60 * 60 * 24 * 365,
            httponly=True, secure=settings.COOKIE_SECURE,
            samesite=settings.COOKIE_SAMESITE, domain=settings.COOKIE_DOMAIN, path="/",
        )

    # Fast in-memory resolution: 0ms database blocking
    if user_id in _known_users:
        return User(id=user_id)

    # First encounter: ensure user exists once and cache in memory
    try:
        user = db.get(User, user_id)
        if user is None:
            user = User(id=user_id, last_seen_at=utcnow())
            db.add(user)
            db.commit()
        _known_users.add(user_id)
        return user
    except Exception:
        _known_users.add(user_id)
        return User(id=user_id)


def owned_conversation(db: Session, conversation_id: str, user_id: str) -> Conversation:
    conversation = db.scalar(select(Conversation).where(
        Conversation.id == conversation_id, Conversation.user_id == user_id
    ))
    if conversation is None:
        # Never hand another visitor's conversation over to the caller.
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation


def serialize_message(message: Message) -> dict:
    return {
        "id": message.id, "role": message.role, "text": message.content,
        "created_at": message.created_at,
        "info": ({"latency": message.latency, "model": message.model,
                  "embedding_model": message.embedding_model, "sources": message.sources or []}
                 if message.role == "assistant" else None),
    }
