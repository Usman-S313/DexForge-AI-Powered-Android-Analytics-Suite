"""DexForge domain errors + FastAPI exception handlers.

Missing external tools surface as HTTP 503 with a JSON body carrying install
steps, never as an opaque 500.
"""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse


class DexForgeError(Exception):
    """Base error for the backend."""

    status_code = 500
    missing_tool: str | None = None

    def __init__(self, message: str, *, missing_tool: str | None = None):
        super().__init__(message)
        self.message = message
        if missing_tool is not None:
            self.missing_tool = missing_tool


class ToolError(DexForgeError):
    """A subprocess tool (apktool/jadx) is missing or returned non-zero."""

    status_code = 503

    def __init__(self, message: str, *, missing_tool: str | None = None, returncode: int | None = None):
        super().__init__(message, missing_tool=missing_tool)
        self.returncode = returncode


class OllamaError(DexForgeError):
    """Ollama is unreachable or returned an error."""

    status_code = 503

    def __init__(self, message: str, *, missing_tool: str | None = "ollama"):
        super().__init__(message, missing_tool=missing_tool)


class SessionError(DexForgeError):
    """An invalid or unknown session/path was requested."""

    status_code = 404


async def dexforge_error_handler(request: Request, exc: DexForgeError):  # noqa: ARG001
    # Late import avoids a circular config <-> errors dependency at import time.
    from .config import to_tool_install_hint

    payload = {"detail": exc.message}
    if exc.missing_tool:
        payload["missing_tool"] = exc.missing_tool
        payload["install_steps"] = to_tool_install_hint(exc.missing_tool)
    return JSONResponse(status_code=exc.status_code, content=payload)
