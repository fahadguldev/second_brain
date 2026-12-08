import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()
_backend_env = Path(__file__).resolve().parent.parent / ".env"
if _backend_env.exists():
    load_dotenv(_backend_env, override=True)

_DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3001",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
    "https://second-brain-phi-opal.vercel.app",
    "https://second-brain-backend-phi.vercel.app",
)


def _parse_cors_origins(raw: str | None) -> list[str]:
    if not raw:
        return []
    return [
        origin
        for origin in (value.strip().rstrip("/").lower() for value in raw.split(","))
        if origin and "://" in origin and "/" not in origin.partition("://")[2]
    ]


class Settings:
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./second_brain.db")
    SESSION_SECRET: str = os.getenv("SESSION_SECRET", "change-me-in-production")
    COOKIE_SECURE: bool = (os.getenv("COOKIE_SECURE") or os.getenv("COOKIES_SECURE", "False")).lower() == "true"
    COOKIE_SAMESITE: str = os.getenv("COOKIE_SAMESITE", "lax")
    COOKIE_DOMAIN: str | None = os.getenv("COOKIE_DOMAIN") or None
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").rstrip("/")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
    ADMIN_EMAILS: set[str] = {
        email.strip().lower() for email in os.getenv("ADMIN_EMAILS", "").split(",") if email.strip()
    }

    # Qdrant
    QDRANT_URL: str = os.getenv("QDRANT_URL", "")
    QDRANT_API_KEY: str = os.getenv("QDRANT_API_KEY", "")
    QDRANT_COLLECTION: str = os.getenv("QDRANT_COLLECTION", "second_brain")

    # Gemini
    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "")
    GEMINI_API_KEYS: list[str] = list(dict.fromkeys(
        val.strip()
        for k, val in os.environ.items()
        if k.startswith("GEMINI_API_KEY") and val.strip()
    ))

    # ElevenLabs Voice API (TTS, Conversational Voice Call & Voice Cloning)
    ELEVENLABS_API_KEY: str = os.getenv("ELEVENLABS_API_KEY", "")
    ELEVENLABS_API_KEYS: list[str] = list(dict.fromkeys(
        [val.strip() for k, val in os.environ.items() if k.startswith("ELEVENLABS_API_KEY") and val.strip()] +
        [k.strip() for k in os.getenv("ELEVENLABS_API_KEYS", "").split(",") if k.strip()]
    ))
    # Default to creator/male clone voice or customizable voice ID
    ELEVENLABS_VOICE_ID: str = os.getenv("ELEVENLABS_VOICE_ID", "vH5LP38dcYJ3CIbC2rKX")
    # eleven_flash_v2_5 offers ultra-low latency (~75ms) ideal for real-time 1-on-1 calls
    ELEVENLABS_MODEL_ID: str = os.getenv("ELEVENLABS_MODEL_ID", "eleven_flash_v2_5")
    ELEVENLABS_STABILITY: float = float(os.getenv("ELEVENLABS_STABILITY", "0.5"))
    ELEVENLABS_SIMILARITY_BOOST: float = float(os.getenv("ELEVENLABS_SIMILARITY_BOOST", "0.75"))
    ELEVENLABS_LATENCY_OPTIMIZATION: int = int(os.getenv("ELEVENLABS_LATENCY_OPTIMIZATION", "3"))

    # Model names from Google AI Studio
    # - Embedding model: models/gemini-embedding-2 produces 3072-dim vectors (matches knowledge_base)
    # - Generation model: gemini-3.5-flash-lite (stable; Google's recommended
    #   Flash-Lite for new projects, and less capacity-constrained than 3.1)
    EMBEDDING_MODEL: str = os.getenv("EMBEDDING_MODEL", "models/gemini-embedding-2")
    EMBEDDING_DIMENSION: int = int(os.getenv("EMBEDDING_DIMENSION", "3072"))
    GENERATION_MODEL: str = os.getenv("GENERATION_MODEL", "gemini-3.5-flash-lite")
    # Tried in order when the primary model is overloaded (503) or times out.
    # A 503 "high demand" is a capacity problem of the *model*, so switching
    # API keys does not help; switching model does. All of these are stable
    # Gemini 3 models that accept thinking_level="minimal".
    GENERATION_FALLBACK_MODELS: list[str] = [
        m.strip()
        for m in os.getenv(
            "GENERATION_FALLBACK_MODELS", "gemini-3.1-flash-lite,gemini-3.6-flash"
        ).split(",")
        if m.strip()
    ]
    # Gemini 3 replaces thinking_budget with thinking_level:
    # minimal | low | medium | high. "minimal" is the lowest-latency setting.
    GEMINI_THINKING_LEVEL: str = os.getenv("GEMINI_THINKING_LEVEL", "minimal")
    # Per-request HTTP timeout (ms). For streams this bounds the wait for each chunk.
    GEMINI_TIMEOUT_MS: int = int(os.getenv("GEMINI_TIMEOUT_MS", "15000"))
    # Same-model retries after a 503 before falling back to the next model.
    GEMINI_OVERLOAD_RETRIES: int = int(os.getenv("GEMINI_OVERLOAD_RETRIES", "1"))
    # Max different keys to try for one model on 429 / auth errors.
    GEMINI_MAX_KEY_ATTEMPTS: int = int(os.getenv("GEMINI_MAX_KEY_ATTEMPTS", "4"))
    # Final (post-rerank) minimum score for a retrieved chunk to count as evidence.
    RAG_SCORE_THRESHOLD: float = float(os.getenv("RAG_SCORE_THRESHOLD", "0.55"))
    # Which Qdrant payload source types are searchable at query time, comma-separated.
    # "all" disables the filter. With tag routing enabled the whole corpus is
    # searchable; source trust is enforced by boosts + the noise slot cap instead.
    RAG_SOURCES: str = os.getenv("RAG_SOURCES", "all")
    # Route retrieval by intent: classify the query against the brain_config topic
    # lexicon and filter candidates to matching topics first.
    RAG_USE_TAGS: bool = os.getenv("RAG_USE_TAGS", "True").lower() == "true"
    # If the tag-filtered search returns fewer hits than this, retry without tags.
    RAG_TAG_MIN_HITS: int = int(os.getenv("RAG_TAG_MIN_HITS", "2"))
    # Max legacy/social points allowed in the final top-k; remaining slots go to
    # curated knowledge. Keeps curated docs from being crowded out while still
    # letting legacy topics (e.g. university advice in DMs) reach the context.
    RAG_NOISE_MAX: int = int(os.getenv("RAG_NOISE_MAX", "4"))

    # Hybrid Search (Dense + Sparse BM25)
    RAG_HYBRID_SEARCH: bool = (os.getenv("RAG_HYBRID_SEARCH", "True")).lower() == "true"
    SPARSE_MODEL: str = os.getenv("SPARSE_MODEL", "Qdrant/bm25")
    SPARSE_VECTOR_NAME: str = os.getenv("SPARSE_VECTOR_NAME", "bm25")
    RAG_HYBRID_SCORE_THRESHOLD: float = float(os.getenv("RAG_HYBRID_SCORE_THRESHOLD", "0.25"))

    # Rate limiting
    RATE_LIMIT_PER_MIN: int = int(os.getenv("RATE_LIMIT_PER_MIN", "60"))
    RATE_LIMIT_PER_DAY: int = int(os.getenv("RATE_LIMIT_PER_DAY", "1000"))

    # CORS
    CORS_ORIGINS: list[str] = list(
        dict.fromkeys(_parse_cors_origins(os.getenv("CORS_ORIGINS")) + list(_DEFAULT_CORS_ORIGINS))
    )

    # App & Brain Config
    BRAIN_CONFIG_PATH: str = os.getenv("BRAIN_CONFIG_PATH", "brain_config.yaml")
    DEBUG: bool = os.getenv("DEBUG", "False").lower() == "true"
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "8000"))

settings = Settings()
