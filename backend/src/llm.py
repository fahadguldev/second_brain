from collections.abc import Iterator
from typing import Optional

from google.genai import types

from src.config import settings
from src.gemini_keys import gemini_key_manager


class GenerationError(RuntimeError):
    """Raised when the generation provider cannot complete a response."""


def _model_chain(primary: str) -> list[str]:
    """Primary model first, then the configured fallbacks, without duplicates."""
    return list(dict.fromkeys([primary, *settings.GENERATION_FALLBACK_MODELS]))


def _config(
    system_instructions: Optional[str],
    thinking_level: Optional[str],
) -> types.GenerateContentConfig:
    # Gemini 3 notes (ai.google.dev, "What's new in Gemini 3.6"):
    # - thinking_budget is replaced by thinking_level; "minimal" is near-off.
    # - temperature / top_p / top_k are deprecated and ignored, so not set here.
    # - Automatic function calling is on by default in the SDK and logs a
    #   warning on Models.generate_content*; we pass no tools, so turn it off.
    return types.GenerateContentConfig(
        system_instruction=system_instructions or None,
        thinking_config=(
            types.ThinkingConfig(thinking_level=thinking_level) if thinking_level else None
        ),
        automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
        http_options=types.HttpOptions(timeout=settings.GEMINI_TIMEOUT_MS),
    )


class GeminiLLM:
    def __init__(self, model: str = settings.GENERATION_MODEL):
        self.model = model

    def generate(
        self,
        prompt: str,
        system_instructions: Optional[str] = None,
        thinking_level: Optional[str] = settings.GEMINI_THINKING_LEVEL,
    ) -> str:
        """Generate a full response, falling back to other models on overload."""
        config = _config(system_instructions, thinking_level)
        try:
            response = gemini_key_manager.run(
                lambda client, model: client.models.generate_content(
                    model=model, contents=prompt, config=config
                ),
                models=_model_chain(self.model),
            )
            return response.text or ""
        except Exception as e:
            raise GenerationError("Could not generate response") from e

    def generate_stream(
        self,
        prompt: str,
        system_instructions: Optional[str] = None,
        thinking_level: Optional[str] = settings.GEMINI_THINKING_LEVEL,
    ) -> Iterator[str]:
        """Stream a response. Falls back to other models only before the first chunk."""
        config = _config(system_instructions, thinking_level)
        try:
            for chunk in gemini_key_manager.stream(
                lambda client, model: client.models.generate_content_stream(
                    model=model, contents=prompt, config=config
                ),
                models=_model_chain(self.model),
            ):
                if chunk.text:
                    yield chunk.text
        except Exception as e:
            raise GenerationError("Could not generate response") from e


# Global instance
llm = GeminiLLM()
