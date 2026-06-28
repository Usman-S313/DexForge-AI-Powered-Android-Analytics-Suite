"""APKTool wrapper.

Runs ``apktool d <apk> -o <dir> -f`` as an async subprocess and yields its
output line-by-line. Resources + smali land under the session's ``apktool_out``.
"""

from __future__ import annotations

from pathlib import Path
from typing import AsyncIterator

from .. import config
from .subprocess_runner import stream_command


async def decompile(apk_path: str, out_dir: Path) -> AsyncIterator[dict]:
    """Decompile an APK into ``out_dir``.

    Equivalent to: ``apktool d <apk> -o <out> -f``
    Yields ``{"stream": ..., "line": ...}`` dicts.
    """
    apk = Path(apk_path)
    if not apk.exists():
        from ..errors import SessionError

        raise SessionError(f"APK file not found: {apk_path!r}")

    out_dir.mkdir(parents=True, exist_ok=True)

    argv = [
        config.APKTOOL_PATH,
        "d",            # decode
        str(apk),       # input apk
        "-o", str(out_dir),
        "-f",           # force overwrite of the output dir
    ]

    async for line in stream_command("apktool", argv):
        yield line
