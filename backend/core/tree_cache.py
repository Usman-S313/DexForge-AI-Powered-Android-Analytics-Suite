"""In-memory cache for session file trees (invalidated on session delete)."""

from __future__ import annotations

from typing import Any

_cache: dict[str, tuple[str, list[dict[str, Any]]]] = {}


def get(session_id: str) -> tuple[str, list[dict[str, Any]]] | None:
    return _cache.get(session_id)


def set(session_id: str, root: str, tree: list[dict[str, Any]]) -> None:
    _cache[session_id] = (root, tree)


def invalidate(session_id: str) -> None:
    _cache.pop(session_id, None)
