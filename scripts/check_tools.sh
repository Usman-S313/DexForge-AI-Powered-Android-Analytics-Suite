#!/usr/bin/env bash
# DexForge prerequisite checker (macOS / Linux)
# Reports which external tools are available on PATH.
set -u

echo "=== DexForge tool check ==="
missing=0

check() {
  local bin="$1" label="$2"
  if command -v "$bin" >/dev/null 2>&1; then
    echo "  [OK] found   $bin   - $label"
    return 0
  else
    echo "  [X] MISSING  $bin   - $label"
    return 1
  fi
}

check python3 "Python (backend runtime)"     || missing=$((missing+1))
check node    "Node.js (frontend runtime)"    || missing=$((missing+1))
check npm     "npm (frontend deps)"           || missing=$((missing+1))
check apktool "APKTool (decompile apk -> smali)" || missing=$((missing+1))
check jadx    "JADX (decompile dex -> Java)"  || missing=$((missing+1))
check ollama  "Ollama (local AI model server)" || missing=$((missing+1))

echo
if [ "$missing" -gt 0 ]; then
  echo "[!] $missing tool(s) missing — DexForge will run but those features report HTTP 503."
else
  echo "[OK] All tools present. Full functionality available."
fi
