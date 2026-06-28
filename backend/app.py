"""DexForge FastAPI application entry point.

Wires the three routers (decompile, files, ai), mounts global exception
handlers, enables permissive CORS (the Vite dev proxy bypasses CORS in dev, but
direct browser access is supported too), and exposes a /health probe used by the
frontend to auto-toggle Mock Mode.

Run with:  ``python app.py``  (or ``uvicorn app:app --reload``)
"""

from __future__ import annotations

import os
import sys
from contextlib import asynccontextmanager

# Allow running both as a module (``python -m backend.app``) and as a script
# (``python backend/app.py``). When run as a script, the parent dir is on the
# path so relative imports still resolve via the ``backend`` package.
if __package__ in (None, ""):
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles

from . import config
from .core import http_client
from .errors import DexForgeError, dexforge_error_handler
from .routers import ai as ai_router
from .routers import decompile as decompile_router
from .routers import files as files_router


@asynccontextmanager
async def lifespan(app: FastAPI):  # noqa: ARG001
    http_client.init_client()
    yield
    await http_client.close_client()


app = FastAPI(
    title="DexForge API",
    description="AI-Powered Automated Android Code Analytics Suite — backend.",
    version="0.1.0",
    lifespan=lifespan,
)

# CORS — open in dev so the React app can call directly if not behind the proxy.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global domain-error handler -> clean 503/404 JSON bodies.
app.add_exception_handler(DexForgeError, dexforge_error_handler)

# Routers
app.include_router(decompile_router.router)
app.include_router(files_router.router)
app.include_router(ai_router.router)


@app.get("/health")
async def health():
    """Lightweight liveness probe. Used by the frontend to toggle Mock Mode."""
    return {
        "status": "ok",
        "service": "dexforge",
        "version": "0.1.0",
        "ollama_url": config.OLLAMA_URL,
        "ollama_model": config.OLLAMA_MODEL,
        "desktop": config.DESKTOP_MODE,
    }


# --------------------------------------------------------------------------- #
# Frontend static serving (desktop mode)
# --------------------------------------------------------------------------- #
# When the production build (frontend/dist) is present, serve it at "/" so the
# whole app runs on a single port. In dev (no build) we expose an API index.
_INDEX = config.STATIC_DIR / "index.html"
if config.STATIC_DIR.exists() and _INDEX.exists():
    # Static assets (hashed JS/CSS) under /assets.
    _assets = config.STATIC_DIR / "assets"
    if _assets.exists():
        app.mount("/assets", StaticFiles(directory=str(_assets)), name="assets")
    for _asset_name in ("favicon.svg", "vite.svg"):
        _p = config.STATIC_DIR / _asset_name
        if _p.exists():
            app.mount(f"/{_asset_name}", StaticFiles(directory=str(config.STATIC_DIR)), name=f"static_{_asset_name}")

    @app.get("/")
    async def _spa_root():
        return FileResponse(str(_INDEX))

    # SPA fallback: any unknown non-/api path returns index.html so client-side
    # routing works. /api/* and /health are still handled by the routers above.
    @app.get("/{full_path:path}")
    async def _spa_fallback(request: Request, full_path: str):
        if full_path.startswith(("api/", "health", "docs", "openapi.json", "redoc")):
            return JSONResponse({"detail": "Not Found"}, status_code=404)
        candidate = config.STATIC_DIR / full_path
        if candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(_INDEX))

else:

    @app.get("/")
    async def root():
        return JSONResponse(
            {
                "name": "DexForge API",
                "docs": "/docs",
                "health": "/health",
                "endpoints": [
                    "POST /api/upload",
                    "POST /api/decompile",
                    "GET  /api/sessions",
                    "DELETE /api/sessions/{id}",
                    "GET  /api/tree",
                    "GET  /api/file",
                    "POST /api/ai/explain",
                ],
            }
        )


def main() -> None:
    """Entry point for ``python app.py`` — runs uvicorn on :8000."""
    import uvicorn

    uvicorn.run(
        "backend.app:app" if __package__ else "app:app",
        host=os.environ.get("DEXFORGE_HOST", "127.0.0.1"),
        port=int(os.environ.get("DEXFORGE_PORT", "8000")),
        reload=False,
        log_level="info",
    )


if __name__ == "__main__":
    main()
