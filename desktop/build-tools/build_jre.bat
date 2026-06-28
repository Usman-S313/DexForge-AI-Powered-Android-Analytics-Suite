@echo off
REM Builds a minimal custom JRE for DexForge into backend\jre\ using jlink.
REM
REM Modules are derived from `jdeps --print-module-deps` over apktool.jar and
REM jadx-1.5.5-all.jar, plus a small safety margin (java.management, java.xml,
REM java.net.http) that jadx's fat-jar shading commonly needs at runtime.
REM
REM Requires a JDK 17+ with jlink (Android Studio JBR is used if JAVA_HOME
REM is unset). Run from the repo root:  desktop\build-tools\build_jre.bat

setlocal
cd /d "%~dp0\..\.."

if "%JAVA_HOME%"=="" (
  REM Prefer a full JDK (needs jmods for jlink). The Android Studio JBR under
  REM Program Files is a runtime-only image with no jmods, so look for Gradle's
  REM cached JDK first, then the Android Studio JBR as a last resort.
  if exist "%USERPROFILE%\.jdks\jbr-17.0.14\jmods" (
    set "JAVA_HOME=%USERPROFILE%\.jdks\jbr-17.0.14"
  ) else if exist "C:\Program Files\Android\Android Studio\jbr\bin\jlink.exe" (
    set "JAVA_HOME=C:\Program Files\Android\Android Studio\jbr"
  )
)

set "JLINK=%JAVA_HOME%\bin\jlink.exe"
set "JMODS=%JAVA_HOME%\jmods"
if not exist "%JLINK%" (
  echo [DexForge] jlink not found. Set JAVA_HOME to a JDK 17+ install. >&2
  exit /b 1
)
if not exist "%JMODS%" (
  echo [DexForge] jmods not found under JAVA_HOME. jlink needs a full JDK, >&2
  echo [DexForge] not a runtime-only image. Install a JDK or set JAVA_HOME. >&2
  exit /b 1
)

if exist "backend\jre" rmdir /s /q "backend\jre"

echo [DexForge] Building minimal JRE into backend\jre using %JAVA_HOME% ...
"%JLINK%" --module-path "%JMODS%" --no-header-files --no-man-pages ^
  --add-modules java.base,java.compiler,java.desktop,java.logging,java.management,java.naming,java.prefs,java.scripting,java.sql,java.xml,java.net.http,jdk.management,jdk.unsupported ^
  --output "backend\jre"

if errorlevel 1 (
  echo [DexForge] jlink failed. >&2
  exit /b 1
)

echo [DexForge] Verifying bundled java:
"backend\jre\bin\java.exe" -version

echo [DexForge] JRE build complete.
endlocal
