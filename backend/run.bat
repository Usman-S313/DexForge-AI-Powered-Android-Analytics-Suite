@echo off
REM DexForge backend launcher (Windows)
REM Installs deps if missing, then starts the FastAPI server on :8000.
setlocal
cd /d "%~dp0"

where python >nul 2>&1
if errorlevel 1 (
  echo [DexForge] Python not found on PATH. Install Python 3.10+.
  exit /b 1
)

python -m pip install -q -r requirements.txt
python app.py
endlocal
