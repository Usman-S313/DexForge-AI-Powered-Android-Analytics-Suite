"""Shared async subprocess runner for the decompilation tools.

Both APKTool and JADX are external CLI binaries. We stream their combined
stdout/stderr line-by-line to the SSE stream so the user sees live progress.

Implements the ``asyncio.create_subprocess_exec`` approach mandated by the spec:
``stdout`` and ``stderr`` are merged so a single reader covers both streams, and
non-zero exit codes raise :class:`ToolError`.
"""

from __future__ import annotations

import asyncio
import shutil
from typing import AsyncIterator

from .. import config
from ..errors import ToolError

# Sentinel for "this line came from stderr" — we merge streams but keep the
# signal so the frontend can colour stderr red.
STDERR = "stderr"
STDOUT = "stdout"


import os
from pathlib import Path

def _resolve_tool(name: str, configured: str) -> str:
    """Return an executable path for a tool, or raise ToolError if missing.

    If the configured value is a bare command name, confirm it is on PATH.
    """
    # If it already looks like an absolute/relative path, check if it exists.
    if configured not in ("apktool", "jadx") and ("/" in configured or "\\" in configured):
        if Path(configured).exists():
            return configured
        raise ToolError(
            f"Configured path for '{name}' does not exist: '{configured}'.",
            missing_tool=name,
        )
    if shutil.which(configured):
        return configured
    raise ToolError(
        f"Required tool '{name}' was not found on PATH (looked for '{configured}').",
        missing_tool=name,
    )


async def stream_command(
    name: str,
    argv: list[str],
    *,
    cwd: str | None = None,
    acceptable_exit_codes: tuple[int, ...] = (0,),
) -> AsyncIterator[dict]:
    """Run ``argv`` as an async subprocess, yielding each output line.

    Each yielded value is ``{"stream": "stdout"|"stderr", "line": str}``.
    Raises :class:`ToolError` on missing binary or an exit code not in
    ``acceptable_exit_codes`` (JADX exits 1 on partial-success, so callers may
    pass ``(0, 1)`` to tolerate it).
    """
    binary = _resolve_tool(name, argv[0])

    cmd_args = list(argv)
    cmd_args[0] = binary

    # Build a subprocess environment that pins Java to the resolved runtime.
    # This matters on Windows where PATH may resolve an older java (e.g. JRE 8)
    # that can't run jadx 1.5.x (needs Java 11+).
    env = dict(os.environ)
    if config.JAVA_EXE:
        jbr = str(Path(config.JAVA_EXE).resolve().parent.parent)  # .../jbr
        env["JAVA_HOME"] = jbr
        # Prepend the bin dir to PATH so 'java' resolves to our JBR first.
        env["PATH"] = str(Path(config.JAVA_EXE).resolve().parent) + os.pathsep + env.get("PATH", "")

    # If the binary is a jar file, run it with java -jar
    if binary.lower().endswith(".jar"):
        java_bin = config.JAVA_EXE
        if not java_bin:
            raise ToolError(
                "Java runtime (java) is required to run the local apktool.jar, "
                "but was not found. Set JAVA_HOME or install a JDK.",
                missing_tool="java",
            )
        execution_args = [java_bin, "-jar"] + cmd_args
    # If the binary is a batch file on Windows, run it with cmd.exe /c
    elif binary.lower().endswith((".bat", ".cmd")) and os.name == "nt":
        execution_args = ["cmd.exe", "/c", binary] + cmd_args[1:]
    else:
        execution_args = cmd_args

    # ``stderr`` is redirected into ``stdout`` so one reader covers both streams.
    proc = await asyncio.create_subprocess_exec(
        *execution_args,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.STDOUT,
        cwd=cwd,
        env=env,
    )

    assert proc.stdout is not None
    # readuntil splits on \n without buffering the whole stream.
    while True:
        raw = await proc.stdout.readline()
        if not raw:
            break
        line = raw.decode("utf-8", errors="replace").rstrip("\r\n")
        yield {"stream": STDOUT, "line": line}

    returncode = await proc.wait()
    if returncode not in acceptable_exit_codes:
        raise ToolError(
            f"{name} exited with code {returncode}.",
            missing_tool=None,
            returncode=returncode,
        )
