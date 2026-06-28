"""Dynamic, isolated session workspaces.

Every decompile job gets its own folder under ``workspace/sessions/`` named
``<apk_stem>_<timestamp>_<short_hash>``. We NEVER wipe a static directory —
this prevents state collisions between concurrent jobs and preserves history.
"""

from __future__ import annotations

import re
import secrets
import shutil
from datetime import datetime
from pathlib import Path

from . import config
from .errors import SessionError

APKTOLLO_OUT = "apktool_out"
JADX_OUT = "jadx_out"


def create_session_dir(apk_name: str) -> Path:
    """Create and return a fresh, isolated session directory."""
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    # Safe slug from the apk stem (letters/digits/._- only).
    stem = Path(apk_name).stem or "app"
    slug = re.sub(r"[^A-Za-z0-9._-]", "_", stem)[:48]
    session_id = f"{slug}_{ts}_{secrets.token_hex(3)}"

    session_dir = config.SESSIONS_DIR / session_id
    (session_dir / APKTOLLO_OUT).mkdir(parents=True, exist_ok=True)
    (session_dir / JADX_OUT).mkdir(parents=True, exist_ok=True)
    return session_dir


def get_session_dir(session_id: str) -> Path:
    """Resolve and validate a session id (no path traversal)."""
    if not session_id or "/" in session_id or "\\" in session_id or ".." in session_id:
        raise SessionError(f"Invalid session id: {session_id!r}")
    session_dir = config.SESSIONS_DIR / session_id
    if not session_dir.is_dir():
        raise SessionError(f"Unknown session: {session_id!r}")
    return session_dir


def list_sessions() -> list[dict]:
    """List existing sessions (newest first) for the 'recent projects' UI."""
    out = []
    for d in config.SESSIONS_DIR.iterdir():
        if not d.is_dir():
            continue
        stat = d.stat()
        out.append(
            {
                "session": d.name,
                "created_at": datetime.fromtimestamp(stat.st_mtime).isoformat(),
            }
        )
    out.sort(key=lambda s: s["created_at"], reverse=True)
    return out


def save_upload(filename: str, data: bytes) -> Path:
    """Persist an uploaded APK under ``workspace/uploads/`` and return its path."""
    if not filename.lower().endswith(".apk"):
        raise SessionError("Only .apk files are accepted.")
    if len(data) > config.MAX_UPLOAD_BYTES:
        max_mb = config.MAX_UPLOAD_BYTES // (1024 * 1024)
        raise SessionError(f"APK exceeds the {max_mb} MB upload limit.")

    stem = Path(filename).stem or "app"
    slug = re.sub(r"[^A-Za-z0-9._-]", "_", stem)[:48]
    dest = config.UPLOADS_DIR / f"{slug}_{secrets.token_hex(4)}.apk"
    dest.write_bytes(data)
    return dest


def delete_session(session_id: str) -> None:
    """Remove a session directory and invalidate any cached tree."""
    session_dir = get_session_dir(session_id)
    shutil.rmtree(session_dir)
    from .core import tree_cache

    tree_cache.invalidate(session_id)


def safe_join(session_dir: Path, rel_path: str) -> Path:
    """Join a session dir with a relative path, refusing escapes."""
    if rel_path is None:
        raise SessionError("Missing path")
    # Normalize and ensure the resolved target stays inside the session dir.
    candidate = (session_dir / rel_path).resolve()
    try:
        candidate.relative_to(session_dir.resolve())
    except ValueError as exc:
        raise SessionError(f"Path escapes session: {rel_path!r}") from exc
    if not candidate.exists():
        raise SessionError(f"Not found: {rel_path!r}")
    return candidate
