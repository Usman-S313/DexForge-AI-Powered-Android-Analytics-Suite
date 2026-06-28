@echo off
REM DexForge — full desktop build pipeline.
REM
REM Produces a Windows NSIS installer + portable folder in release\.
REM Steps:
REM   1. Build the React frontend -> frontend\dist
REM   2. Build the minimal JRE      -> backend\jre      (skipped if exists)
REM   3. Package the Python backend -> dist\DexForgeBackend
REM   4. Package the Electron app   -> release\DexForge-Setup-x.y.z.exe
REM
REM Run from the repo root:  desktop\build-tools\build_all.bat

setlocal enabledelayedexpansion
cd /d "%~dp0\..\.."
echo ============================================================
echo  DexForge desktop build — %date% %time%
echo ============================================================

REM ---- 1. Frontend ----
echo.
echo [1/4] Building frontend...
pushd frontend
call npm install || goto :fail
call npm run build || goto :fail
popd
if not exist "frontend\dist\index.html" (
  echo [DexForge] frontend build missing frontend\dist\index.html >&2
  goto :fail
)

REM ---- 2. Minimal JRE (only if not already built) ----
echo.
echo [2/4] Ensuring minimal JRE...
if not exist "backend\jre\bin\java.exe" (
  call "desktop\build-tools\build_jre.bat" || goto :fail
) else (
  echo       backend\jre already present, skipping jlink.
)

REM ---- 3. Python backend (PyInstaller) ----
echo.
echo [3/4] Packaging backend with PyInstaller...
python -m PyInstaller backend.spec --noconfirm --clean || goto :fail
if not exist "dist\DexForgeBackend\DexForgeBackend.exe" (
  echo [DexForge] backend exe missing after PyInstaller >&2
  goto :fail
)

REM ---- 4. Electron app (electron-builder) ----
echo.
echo [4/4] Packaging Electron app (NSIS installer)...
pushd desktop
call npm install || goto :fail
call npm run dist || goto :fail
popd

echo.
echo ============================================================
echo  Build complete.
echo  Installer:  release\DexForge-Setup-*.exe
echo ============================================================
endlocal
exit /b 0

:fail
echo.
echo [DexForge] BUILD FAILED. >&2
endlocal
exit /b 1
