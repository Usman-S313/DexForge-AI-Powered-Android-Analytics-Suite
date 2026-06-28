"""PyInstaller entry point for the DexForge backend.

This is the script that becomes ``DexForgeBackend.exe``. It imports the FastAPI
app object directly (rather than the ``backend.app:app`` module string, which
uvicorn can't resolve inside a frozen build) and runs uvicorn programmatically.

Launched by the Electron main process with ``DEXFORGE_DESKTOP=1`` so the backend
writes its workspace to %APPDATA%/DexForge and serves the bundled frontend.
"""

from __future__ import annotations

import os
import sys

# When frozen, the bundled backend package lives under sys._MEIPASS. Add it to
# the front of sys.path so ``import backend`` resolves to the bundled source.
_MEIPASS = getattr(sys, "_MEIPASS", None)
if _MEIPASS and _MEIPASS not in sys.path:
    sys.path.insert(0, _MEIPASS)

# Desktop mode on by default for the packaged exe.
os.environ.setdefault("DEXFORGE_DESKTOP", "1")

import uvicorn  # noqa: E402

from backend.app import app  # noqa: E402


def main() -> None:
    uvicorn.run(
        app,
        host=os.environ.get("DEXFORGE_HOST", "127.0.0.1"),
        port=int(os.environ.get("DEXFORGE_PORT", "8000")),
        log_level=os.environ.get("DEXFORGE_LOG_LEVEL", "info"),
        # No reload in a frozen build; one worker keeps it predictable.
        access_log=False,
    )


if __name__ == "__main__":
    main()
