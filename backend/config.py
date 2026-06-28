"""DexForge backend configuration.

All values are environment-overridable so the app runs with sensible defaults
but can be tuned without code changes.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# --------------------------------------------------------------------------- #
# Frozen / desktop detection
# --------------------------------------------------------------------------- #
# When PyInstaller packages the backend, sys._MEIPASS points at the temp dir
# holding bundled data, and sys.executable is the standalone exe. In normal dev
# both fall back to the source layout.
FROZEN = getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS")
DESKTOP_MODE = str(os.environ.get("DEXFORGE_DESKTOP", "0")) == "1"

# Root of the backend tree (bundled tools/jre live here):
#  - dev:        <repo>/backend
#  - packaged:   dir containing DexForgeBackend.exe
def _backend_root() -> Path:
    if FROZEN:
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


BACKEND_DIR = _backend_root()

# Bundled data dir: PyInstaller's _MEIPASS when frozen, else the source backend dir.
DATA_ROOT = Path(sys._MEIPASS).resolve() if FROZEN else BACKEND_DIR

PROJECT_ROOT = BACKEND_DIR.parent

# --------------------------------------------------------------------------- #
# Paths
# --------------------------------------------------------------------------- #
# In desktop mode, decompile output goes to the user's AppData (always writable,
# never inside Program Files) so the app is portable-safe. In dev it stays in
# the repo workspace/ for convenience.
def _workspace_dir() -> Path:
    override = os.environ.get("DEXFORGE_WORKSPACE")
    if override:
        return Path(override).resolve()
    if DESKTOP_MODE and os.name == "nt":
        base = os.environ.get("APPDATA") or str(Path.home() / "AppData" / "Roaming")
        return Path(base) / "DexForge" / "workspace"
    return (PROJECT_ROOT / "workspace").resolve()


WORKSPACE_DIR = _workspace_dir()
WORKSPACE_DIR.mkdir(parents=True, exist_ok=True)
SESSIONS_DIR = WORKSPACE_DIR / "sessions"
SESSIONS_DIR.mkdir(parents=True, exist_ok=True)
UPLOADS_DIR = WORKSPACE_DIR / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)

# Built frontend (served by FastAPI at "/" in desktop mode). When frozen, the
# dist is bundled as data under DATA_ROOT.
STATIC_DIR = (DATA_ROOT / "frontend_dist").resolve()
if not STATIC_DIR.exists():
    STATIC_DIR = (PROJECT_ROOT / "frontend" / "dist").resolve()

# --------------------------------------------------------------------------- #
# External tools
# --------------------------------------------------------------------------- #
# Resolved via env override or left on PATH; availability is checked lazily.
# Automatically detect and use bundled tools. In a frozen build these live under
# DATA_ROOT (PyInstaller's _internal), so we look there; in dev they sit next to
# the source under backend/tools.
def _bundled(*parts: str) -> Path:
    """Resolve a path under the bundled-data root (frozen) or backend dir (dev)."""
    return DATA_ROOT.joinpath(*parts)


_LOCAL_APKTOOL = _bundled("tools", "apktool.jar")
_LOCAL_JADX = _bundled("tools", "jadx-1.5.5", "bin", "jadx.bat")

APKTOOL_PATH = os.environ.get(
    "APKTOOL_PATH",
    str(_LOCAL_APKTOOL) if _LOCAL_APKTOOL.exists() else "apktool"
)
JADX_PATH = os.environ.get(
    "JADX_PATH",
    str(_LOCAL_JADX) if _LOCAL_JADX.exists() else "jadx"
)
JADX_THREADS = int(os.environ.get("JADX_THREADS", "8"))

# --------------------------------------------------------------------------- #
# Java runtime (required to launch the jar-based tools)
# --------------------------------------------------------------------------- #
def _resolve_java() -> str:
    """Locate a java executable.

    Order: bundled JRE -> JAVA_HOME -> common installs -> PATH.
    The bundled JRE (desktop mode) wins so the app is self-contained.
    """
    # 0. Bundled JRE shipped with the app. In a frozen build the JRE lives under
    #    DATA_ROOT (_internal), so look there; fall back to the backend dir.
    exe = "java.exe" if os.name == "nt" else "java"
    for root in (DATA_ROOT, BACKEND_DIR):
        bundled_jre_bin = root / "jre" / "bin" / exe
        if bundled_jre_bin.exists():
            return str(bundled_jre_bin)

    # 1. Explicit JAVA_HOME
    jh = os.environ.get("JAVA_HOME")
    if jh:
        candidate = Path(jh) / "bin" / ("java.exe" if os.name == "nt" else "java")
        if candidate.exists():
            return str(candidate)

    # 2. Common Windows install locations (dev fallback)
    if os.name == "nt":
        common = [
            r"C:\Program Files\Android\Android Studio\jbr",
            r"C:\Program Files\Eclipse Adoptium",
            r"C:\Program Files\Java",
        ]
        for root in common:
            root_path = Path(root)
            if not root_path.exists():
                continue
            direct = root_path / "bin" / "java.exe"
            if direct.exists():
                return str(direct)
            for sub in sorted(root_path.iterdir(), reverse=True):
                c = sub / "bin" / "java.exe"
                if c.exists():
                    return str(c)

    # 3. PATH
    import shutil
    return shutil.which("java") or ""


JAVA_EXE = _resolve_java()

# Max APK upload size (bytes) and max file size returned to the Monaco editor.
MAX_UPLOAD_BYTES = int(os.environ.get("DEXFORGE_MAX_UPLOAD_MB", "200")) * 1024 * 1024
MAX_FILE_BYTES = int(os.environ.get("DEXFORGE_MAX_FILE_KB", "512")) * 1024

# --------------------------------------------------------------------------- #
# Ollama
# --------------------------------------------------------------------------- #
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen2.5-coder:7b")

# The malware-analyst persona mandated by the spec. Mixed Roman Urdu/English,
# flagging suspicious behaviour (hidden URLs, credential exfiltration, etc.).
SYSTEM_PROMPT = (
    "You are an expert malware analyst and reverse engineer. Explain the "
    "provided Android decompiled source code or assembly in clear, concise "
    "Roman Urdu/English mixed language. Break down its functionality and flag "
    "any suspicious behavior (like hidden URLs or credential stealing)."
)

# --------------------------------------------------------------------------- #
# Streaming (SSE) — the critical buffering fix
# --------------------------------------------------------------------------- #
# These headers defeat proxy/reverse-proxy buffering so apktool/jadx lines and
# Ollama tokens flush to the browser immediately.
SSE_HEADERS = {
    "Cache-Control": "no-cache",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
}

# --------------------------------------------------------------------------- #
# Misc
# --------------------------------------------------------------------------- #
# Directory names pruned from the file tree to keep the sidebar clean.
PRUNED_DIRS = {
    "build",
    ".gradle",
    "kotlin",
    "META-INF",
    "original",
    "__pycache__",
    ".DS_Store",
}
PRUNED_EXTS = {".class", ".dex", ".arsc"}


def to_tool_install_hint(missing: str) -> str:
    """Human-readable install steps surfaced in HTTP 503 bodies."""
    hints = {
        "apktool": (
            "Install APKTool: https://ibotpeaches.github.io/Apktool/install/ — "
            "then either add it to PATH or set APKTOOL_PATH to its binary."
        ),
        "jadx": (
            "Install JADX: https://github.com/skylot/jadx/releases — then add "
            "'jadx' (or 'jadx.bat' on Windows) to PATH, or set JADX_PATH."
        ),
        "ollama": (
            "Install & run Ollama: https://ollama.com — then "
            "'ollama pull qwen2.5-coder:7b'. Configure via OLLAMA_URL / OLLAMA_MODEL."
        ),
        "java": (
            "Java is required to run APKTool/JADX. Install a JDK (e.g. from "
            "https://adoptium.net) or set JAVA_HOME to an existing install."
        ),
    }
    return hints.get(missing, f"External tool '{missing}' is not available.")
