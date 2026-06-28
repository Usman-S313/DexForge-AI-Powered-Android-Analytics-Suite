"""Decompilation endpoint — the heart of the ingestion pipeline.

``POST /api/upload``            multipart APK upload → saved path
``POST /api/decompile``         runs APKTool + JADX in parallel (SSE)

SSE event types:
  - ``session``  {session: str}            created session id
  - ``log``      {stream, line, phase?}    a stdout/stderr line
  - ``progress`` {phase: "parallel"}       both tools started
  - ``done``     {session, tree_root}      success, ready to browse
  - ``error``    {detail, ...}             failure (tool missing / crashed)
"""

from __future__ import annotations

import asyncio
import json
import os
from pathlib import Path
from typing import AsyncIterator

from fastapi import APIRouter, File, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from .. import config, workspace
from ..core import apk_tool, jadx_tool, tree_cache
from ..errors import DexForgeError, SessionError, ToolError

router = APIRouter(prefix="/api", tags=["decompile"])


class DecompileRequest(BaseModel):
    apk_path: str = Field(..., description="Absolute path to the .apk on disk")


def _sse(event: str, data: dict | str) -> str:
    payload = data if isinstance(data, str) else json.dumps(data)
    return f"event: {event}\ndata: {payload}\n\n"


def _resolve_apk_path(apk_path: str) -> str:
    """Resolve uploaded or bare filename paths to an on-disk APK."""
    path_obj = Path(apk_path)
    if path_obj.is_absolute() and path_obj.exists():
        return str(path_obj)

    candidates = [
        config.UPLOADS_DIR / path_obj.name,
        Path.cwd() / path_obj.name,
        config.PROJECT_ROOT / path_obj.name,
    ]
    if not path_obj.is_absolute():
        candidates.insert(0, path_obj)

    user_home = Path(os.path.expanduser("~"))
    candidates.extend(
        [
            user_home / "Downloads" / path_obj.name,
            user_home / "Desktop" / path_obj.name,
        ]
    )

    for candidate in candidates:
        if candidate.exists() and candidate.is_file():
            return str(candidate.resolve())

    raise SessionError(f"APK file not found: {apk_path!r}")


async def _pump_tool(
    phase: str,
    iterator: AsyncIterator[dict],
    queue: asyncio.Queue,
) -> None:
    try:
        async for entry in iterator:
            tagged = {**entry, "phase": phase}
            await queue.put(("log", tagged))
    except Exception as exc:
        await queue.put(("error", exc))
    finally:
        await queue.put(("done", phase))


async def _run_parallel(apk_path: str, apktool_out: Path, jadx_out: Path):
    """Run apktool and jadx concurrently, merging log lines as they arrive."""
    queue: asyncio.Queue = asyncio.Queue()
    tasks = [
        asyncio.create_task(
            _pump_tool("apktool", apk_tool.decompile(apk_path, apktool_out), queue)
        ),
        asyncio.create_task(
            _pump_tool("jadx", jadx_tool.decompile(apk_path, jadx_out), queue)
        ),
    ]

    finished = 0
    first_error: Exception | None = None
    while finished < len(tasks):
        kind, payload = await queue.get()
        if kind == "log":
            yield _sse("log", payload)
        elif kind == "error":
            if first_error is None:
                first_error = payload
        elif kind == "done":
            finished += 1

    await asyncio.gather(*tasks, return_exceptions=True)
    if first_error is not None:
        raise first_error


async def _run(apk_path: str):
    apk_path = _resolve_apk_path(apk_path)

    session_dir = workspace.create_session_dir(Path(apk_path).name)
    session_id = session_dir.name
    yield _sse("session", {"session": session_id})

    apktool_out = session_dir / workspace.APKTOLLO_OUT
    jadx_out = session_dir / workspace.JADX_OUT

    try:
        yield _sse("progress", {"phase": "parallel"})
        async for event in _run_parallel(apk_path, apktool_out, jadx_out):
            yield event

        tree_cache.invalidate(session_id)
        yield _sse(
            "done",
            {
                "session": session_id,
                "tree_root": str(session_dir.relative_to(config.WORKSPACE_DIR)),
            },
        )
    except (ToolError, SessionError) as exc:
        payload = {"detail": exc.message}
        if exc.missing_tool:
            payload["missing_tool"] = exc.missing_tool
            payload["install_steps"] = config.to_tool_install_hint(exc.missing_tool)
        yield _sse("error", payload)
    except DexForgeError as exc:  # pragma: no cover - defensive
        yield _sse("error", {"detail": exc.message})


@router.post("/upload")
async def upload_apk(file: UploadFile = File(...)):
    """Accept a browser-uploaded APK and persist it under ``workspace/uploads/``."""
    if not file.filename or not file.filename.lower().endswith(".apk"):
        raise SessionError("Only .apk files are accepted.")
    data = await file.read()
    saved = workspace.save_upload(file.filename, data)
    return {
        "apk_path": str(saved),
        "filename": file.filename,
        "size": len(data),
    }


@router.post("/decompile")
async def decompile(req: DecompileRequest):
    return StreamingResponse(
        _run(req.apk_path),
        media_type="text/event-stream",
        headers=config.SSE_HEADERS,
    )
