"""JADX wrapper.

Runs ``jadx -d <dir> <apk>`` as an async subprocess and yields its output
line-by-line. Decompiled Java lands under the session's ``jadx_out``.
"""

from __future__ import annotations

from pathlib import Path
from typing import AsyncIterator

from .. import config
from .subprocess_runner import stream_command


async def decompile(apk_path: str, out_dir: Path) -> AsyncIterator[dict]:
    """Decompile an APK's dex into Java sources under ``out_dir``.

    Equivalent to: ``jadx -d <out> <apk>``
    Yields ``{"stream": ..., "line": ...}`` dicts.
    """
    apk = Path(apk_path)
    if not apk.exists():
        from ..errors import SessionError

        raise SessionError(f"APK file not found: {apk_path!r}")

    out_dir.mkdir(parents=True, exist_ok=True)

    argv = [
        config.JADX_PATH,
        "-d",
        str(out_dir),
        "-j",
        str(config.JADX_THREADS),
        "--no-res",
        str(apk),
    ]

    # JADX exits 1 on partial success (e.g. a handful of classes failed to
    # decompile cleanly) even when the vast majority of output is produced.
    # Treat codes 0 and 1 as acceptable; the file-tree endpoint will surface
    # whatever Java sources were successfully generated.
    async for line in stream_command("jadx", argv, acceptable_exit_codes=(0, 1)):
        yield line
