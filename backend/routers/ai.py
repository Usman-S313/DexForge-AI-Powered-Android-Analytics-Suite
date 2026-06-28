"""AI explainer endpoint — streams Ollama's reply as SSE.

``POST /api/ai/explain`` proxies the selected code to Ollama's
``/api/generate`` (model defaults to ``deepseek-coder``) and forwards each
``response`` token as an SSE ``token`` event so the chat panel renders live.

SSE event types:
  - ``token`` {text}   a streamed text chunk
  - ``done``  {model}  generation finished
  - ``error`` {detail} Ollama unreachable or errored
"""

from __future__ import annotations

import json

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .. import config
from ..core import ai_agent
from ..errors import DexForgeError, OllamaError

router = APIRouter(prefix="/api", tags=["ai"])


class ExplainRequest(BaseModel):
    code: str = Field(..., description="Selected code to explain")
    language: str | None = Field(None, description="Monaco language id")
    file: str | None = Field(None, description="Originating file path")
    model: str | None = Field(None, description="Override Ollama model")


def _sse(event: str, data: dict | str) -> str:
    payload = data if isinstance(data, str) else json.dumps(data)
    return f"event: {event}\ndata: {payload}\n\n"


async def _stream(req: ExplainRequest):
    try:
        async for token in ai_agent.explain(
            req.code,
            language=req.language,
            file=req.file,
            model=req.model,
        ):
            yield _sse("token", {"text": token})
        yield _sse("done", {"model": req.model or config.OLLAMA_MODEL})
    except OllamaError as exc:
        payload = {"detail": exc.message}
        if exc.missing_tool:
            payload["missing_tool"] = exc.missing_tool
            payload["install_steps"] = config.to_tool_install_hint(exc.missing_tool)
        yield _sse("error", payload)
    except DexForgeError as exc:  # pragma: no cover - defensive
        yield _sse("error", {"detail": exc.message})


@router.post("/ai/explain")
async def explain(req: ExplainRequest):
    return StreamingResponse(
        _stream(req),
        media_type="text/event-stream",
        headers=config.SSE_HEADERS,
    )
