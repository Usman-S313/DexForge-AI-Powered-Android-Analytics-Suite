"""Ollama integration.

Proxies an explain request to the local Ollama ``/api/generate`` endpoint and
streams ``response`` tokens back as an async iterator. Uses the malware-analyst
system prompt mandated by the spec.

Default model is ``deepseek-coder``; override with the ``OLLAMA_MODEL`` env var
(per-request override also supported via the ``model`` field).
"""

from __future__ import annotations

import json
from typing import AsyncIterator

import httpx

from .. import config
from ..errors import OllamaError
from . import http_client


def _build_prompt(code: str, language: str | None, file: str | None) -> str:
    lang = language or "code"
    origin = f" from `{file}`" if file else ""
    return (
        f"Analyse the following {lang}{origin} and explain its purpose, "
        f"highlight anything suspicious, and use mixed Roman Urdu/English.\n\n"
        f"```{lang}\n{code}\n```"
    )


async def explain(
    code: str,
    *,
    language: str | None = None,
    file: str | None = None,
    model: str | None = None,
) -> AsyncIterator[str]:
    """Stream an explanation from Ollama, yielding text chunks.

    Raises :class:`OllamaError` if the server is unreachable or returns an
    error status.
    """
    if not code or not code.strip():
        yield "Nothing to explain — empty selection."
        return

    payload = {
        "model": model or config.OLLAMA_MODEL,
        "system": config.SYSTEM_PROMPT,
        "prompt": _build_prompt(code, language, file),
        "stream": True,
    }

    url = f"{config.OLLAMA_URL}/api/generate"
    try:
        client = http_client.get_client()
        async with client.stream("POST", url, json=payload) as resp:
            if resp.status_code != 200:
                body = (await resp.aread()).decode("utf-8", "replace")
                raise OllamaError(
                    f"Ollama returned HTTP {resp.status_code}: {body[:300]}"
                )
            async for raw in resp.aiter_lines():
                if not raw:
                    continue
                try:
                    obj = json.loads(raw)
                except json.JSONDecodeError:
                    continue
                token = obj.get("response")
                if token:
                    yield token
                if obj.get("done"):
                    return
    except httpx.HTTPError as exc:
        raise OllamaError(
            f"Cannot reach Ollama at {config.OLLAMA_URL} ({exc.__class__.__name__}). "
            "Is `ollama serve` running?"
        ) from exc
