@echo off
REM DexForge prerequisite checker (Windows)
REM Reports which external tools are available on PATH.

setlocal enabledelayedexpansion
echo === DexForge tool check ===
set /a missing=0

call :check "python" "Python - backend runtime" || set /a missing+=1
call :check "node"   "Node.js - frontend runtime" || set /a missing+=1
call :check "npm"    "npm - frontend deps" || set /a missing+=1
call :check "apktool" "APKTool - decompile apk to smali" || set /a missing+=1
call :check "jadx"    "JADX - decompile dex to Java" || set /a missing+=1
call :check "ollama"  "Ollama - local AI model server" || set /a missing+=1

echo.
if %missing% gtr 0 (
  echo [WARN] %missing% tool^(s^) missing - DexForge will run but those features report HTTP 503.
) else (
  echo [OK] All tools present. Full functionality available.
)
endlocal
exit /b 0

:check
where %~1 >nul 2>&1
if not errorlevel 1 (
  echo   [OK] found   %~1   - %~2
  exit /b 0
)

if "%~1"=="apktool" (
  if exist "%~dp0..\backend\tools\apktool.jar" (
    echo   [OK] found   %~1   - %~2 [local jar]
    exit /b 0
  )
)
if "%~1"=="jadx" (
  if exist "%~dp0..\backend\tools\jadx-1.5.5\bin\jadx.bat" (
    echo   [OK] found   %~1   - %~2 [local bat]
    exit /b 0
  )
)

echo   [X] MISSING  %~1   - %~2
exit /b 1
