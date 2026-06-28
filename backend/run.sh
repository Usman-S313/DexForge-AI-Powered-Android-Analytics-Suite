#!/usr/bin/env bash
# DexForge backend launcher (macOS / Linux)
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v python3 >/dev/null 2>&1; then
  echo "[DexForge] python3 not found on PATH. Install Python 3.10+." >&2
  exit 1
fi

python3 -m pip install -q -r requirements.txt
python3 app.py
