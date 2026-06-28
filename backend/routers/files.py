"""File-tree + file-content endpoints.

- ``GET /api/sessions``                 list recent decompile sessions
- ``DELETE /api/sessions/{session_id}`` remove a session workspace
- ``GET /api/tree?session=``            nested JSON tree of a session's output
- ``GET /api/file?session=&path=``      raw file content + detected language
"""

from __future__ import annotations

import asyncio
import mimetypes
from pathlib import Path

from fastapi import APIRouter, Query

from .. import config, workspace
from ..core import tree_cache
from ..errors import SessionError

router = APIRouter(prefix="/api", tags=["files"])

LANGUAGE_BY_EXT = {
    ".java": "java",
    ".kt": "kotlin",
    ".xml": "xml",
    ".smali": "smali",
    ".json": "json",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".md": "markdown",
    ".txt": "plaintext",
    ".properties": "ini",
}


def _language_for(path: Path) -> str:
    return LANGUAGE_BY_EXT.get(path.suffix.lower(), "plaintext")


def _walk(directory: Path) -> list[dict]:
    """Recursively build a nested tree of a directory, pruning noise."""
    nodes: list[dict] = []
    try:
        entries = sorted(directory.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
    except PermissionError:
        return nodes
    for entry in entries:
        name = entry.name
        if name in config.PRUNED_DIRS:
            continue
        if entry.suffix.lower() in config.PRUNED_EXTS:
            continue
        if entry.is_dir():
            children = _walk(entry)
            if children:
                nodes.append(
                    {
                        "name": name,
                        "path": str(entry.relative_to(config.WORKSPACE_DIR)),
                        "type": "dir",
                        "children": children,
                    }
                )
        else:
            nodes.append(
                {
                    "name": name,
                    "path": str(entry.relative_to(config.WORKSPACE_DIR)),
                    "type": "file",
                    "language": _language_for(entry),
                }
            )
    return nodes


def _pick_tree_root(session_dir: Path) -> tuple[Path, str]:
    for candidate in (workspace.JADX_OUT, workspace.APKTOLLO_OUT):
        root = session_dir / candidate
        if root.is_dir() and any(root.iterdir()):
            return root, candidate
    return session_dir, "."


@router.get("/sessions")
async def get_sessions():
    return {"sessions": workspace.list_sessions()}


@router.delete("/sessions/{session_id}")
async def delete_session(session_id: str):
    workspace.delete_session(session_id)
    return {"deleted": session_id}


@router.get("/tree")
async def get_tree(session: str = Query(..., description="Session id")):
    cached = tree_cache.get(session)
    if cached is not None:
        root_name, tree = cached
        return {"session": session, "root": root_name, "tree": tree, "cached": True}

    session_dir = workspace.get_session_dir(session)
    browse_root, root_name = _pick_tree_root(session_dir)
    tree = await asyncio.to_thread(_walk, browse_root)
    tree_cache.set(session, root_name, tree)
    return {"session": session, "root": root_name, "tree": tree, "cached": False}


@router.get("/file")
async def get_file(
    path: str = Query(..., description="Path relative to the workspace root"),
    session: str | None = Query(None),
):
    full = (config.WORKSPACE_DIR / path).resolve()
    try:
        full.relative_to(config.WORKSPACE_DIR.resolve())
    except ValueError as exc:
        raise SessionError(f"Path escapes workspace: {path!r}") from exc
    if not full.is_file():
        raise SessionError(f"Not a file: {path!r}")

    size = full.stat().st_size
    if size > config.MAX_FILE_BYTES:
        max_kb = config.MAX_FILE_BYTES // 1024
        raise SessionError(
            f"File too large for editor preview ({size // 1024} KB; limit {max_kb} KB)."
        )

    try:
        content = full.read_text(encoding="utf-8", errors="replace")
    except UnicodeDecodeError:
        raw = full.read_bytes()
        if b"\x00" in raw[:8192]:
            raise SessionError(f"Binary file cannot be previewed: {path!r}")
        content = raw.decode("latin-1", errors="replace")

    mime, _ = mimetypes.guess_type(full.name)
    return {
        "session": session,
        "path": path,
        "language": _language_for(full),
        "mime": mime,
        "size": size,
        "content": content,
    }
