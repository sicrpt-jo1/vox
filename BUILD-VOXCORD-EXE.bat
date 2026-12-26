@echo off
setlocal EnableExtensions
title Build Voxcord Windows Installer (.exe)
cd /d "%~dp0"

echo =========================================================
echo   Voxcord - Fully Automatic .exe Builder (No Source Ship)
echo =========================================================
echo.

if not exist "package.json" goto :missing_project

call :refresh_path

REM ---------------------------------------------------------
REM Detect missing prerequisites (flat logic, no nested parens)
REM ---------------------------------------------------------
set "NEED_NODE=1"
where node >nul 2>nul && set "NEED_NODE=0"
if exist "%ProgramFiles%\nodejs\node.exe" set "NEED_NODE=0"

call :check_msvc
set "NEED_MSVC=1"
if "%MSVC_OK%"=="1" set "NEED_MSVC=0"

call :check_webview2
set "NEED_WEBVIEW2=1"
if "%WV2_OK%"=="1" set "NEED_WEBVIEW2=0"

set "NEED_RUST=1"
where cargo >nul 2>nul && set "NEED_RUST=0"
if exist "%USERPROFILE%\.cargo\bin\cargo.exe" set "NEED_RUST=0"

echo Status check:
echo   NEED_NODE=%NEED_NODE%  NEED_MSVC=%NEED_MSVC%  NEED_WEBVIEW2=%NEED_WEBVIEW2%  NEED_RUST=%NEED_RUST%
echo.

set "NEED_ADMIN=0"
if "%NEED_NODE%"=="1" set "NEED_ADMIN=1"
if "%NEED_MSVC%"=="1" set "NEED_ADMIN=1"
if "%NEED_WEBVIEW2%"=="1" set "NEED_ADMIN=1"

if "%NEED_ADMIN%"=="0" goto :after_admin
fltmc >nul 2>nul
if not errorlevel 1 goto :after_admin
if /I "%~1"=="--elevated" goto :after_admin

echo [SETUP] Requesting Administrator permission to install missing tools...
echo ^(Click "Yes" on the Windows UAC prompt to continue.^)
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath 'cmd.exe' -ArgumentList '/k \"\"%~f0\"\" --elevated' -Verb RunAs"
if errorlevel 1 (
  echo [WARNING] UAC prompt was declined. Continuing without admin rights...
  goto :after_admin
)
exit /b 0

:after_admin
set "HAS_WINGET=0"
winget --version >nul 2>nul && set "HAS_WINGET=1"
ver >nul

if "%NEED_NODE%"=="1" call :install_node || goto :fail

if "%NEED_MSVC%"=="1" call :install_msvc || goto :fail

if "%NEED_WEBVIEW2%"=="1" call :install_webview2

if "%NEED_RUST%"=="1" call :install_rust || goto :fail

if exist "%USERPROFILE%\.cargo\bin\rustup.exe" (
  "%USERPROFILE%\.cargo\bin\rustup.exe" default stable-x86_64-pc-windows-msvc >nul 2>nul
)

set "NPM_CMD=npm"
if exist "%ProgramFiles%\nodejs\npm.cmd" set "NPM_CMD=%ProgramFiles%\nodejs\npm.cmd"
set "NPX_CMD=npx"
if exist "%ProgramFiles%\nodejs\npx.cmd" set "NPX_CMD=%ProgramFiles%\nodejs\npx.cmd"

call "%NPM_CMD%" --version >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js/npm still not available. Restart Windows once and run this file again.
  goto :fail
)

call :refresh_path
where cargo >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Rust/cargo still not available. Restart Windows once and run this file again.
  goto :fail
)

REM ---------------------------------------------------------
REM Build minified frontend & stripped Windows .exe installer
REM ---------------------------------------------------------
echo.
echo [BUILD 1/3] Installing npm dependencies...
call "%NPM_CMD%" install
if errorlevel 1 (
  echo [ERROR] npm install failed.
  goto :fail
)

echo.
echo [BUILD 2/3] Compiling Voxcord Windows .exe installer ^(NO source code or .map files^)...
echo ^(First Rust build can take 5-15 minutes.^)
call "%NPX_CMD%" --yes @tauri-apps/cli@2 build --bundles nsis
if errorlevel 1 (
  echo.
  echo [ERROR] Tauri build failed. See the error message above.
  goto :fail
)

if exist "dist\" del /s /q "dist\*.map" >nul 2>nul

echo.
echo [BUILD 3/3] Packaging standalone .exe output ^(zero source code^)...
if exist "release-output\" rmdir /s /q "release-output"
mkdir "release-output"

set "FOUND_EXE=0"
if exist "src-tauri\target\release\bundle\nsis\" (
  for %%F in ("src-tauri\target\release\bundle\nsis\*.exe") do (
    copy /Y "%%F" "release-output\%%~nxF" >nul
    set "FOUND_EXE=1"
    echo Ready: "%~dp0release-output\%%~nxF"
  )
)

if "%FOUND_EXE%"=="1" (
  echo.
  echo =========================================================
  echo   DONE! Your standalone .exe installer is in:
  echo     "%~dp0release-output\"
  echo.
  echo   - Auto-downloads WebView2 silently if missing
  echo   - Zero source code or .map files in release-output\
  echo   - Share ONLY the .exe file.
  echo =========================================================
  explorer "release-output"
) else (
  echo [WARNING] Build finished, but no .exe was found in src-tauri\target\release\bundle\nsis\.
)

echo.
pause
exit /b 0

:missing_project
echo [ERROR] Missing package.json in "%~dp0"
echo Put BUILD-VOXCORD-EXE.bat INSIDE the extracted Voxcord project folder
echo ^(next to package.json and src-tauri\^) and run it from there.
echo.
pause
exit /b 1

:fail
echo.
echo Build stopped due to an error above.
pause
exit /b 1

REM =========================================================
REM Subroutines
REM =========================================================

:check_msvc
set "MSVC_OK=0"
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if not exist "%VSWHERE%" exit /b 0
for /f "usebackq tokens=*" %%P in (`"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul`) do (
  if not "%%P"=="" set "MSVC_OK=1"
)
exit /b 0

:check_webview2
set "WV2_OK=0"
reg query "HKLM\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" /v pv >nul 2>nul && set "WV2_OK=1"
reg query "HKLM\SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" /v pv >nul 2>nul && set "WV2_OK=1"
reg query "HKCU\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}" /v pv >nul 2>nul && set "WV2_OK=1"
exit /b 0

:install_node
echo [SETUP 1/4] Downloading and installing Node.js LTS...
if "%HAS_WINGET%"=="1" winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
call :refresh_path
if exist "%ProgramFiles%\nodejs\node.exe" exit /b 0
where node >nul 2>nul && exit /b 0

echo [SETUP 1/4] Downloading Node.js LTS MSI directly from nodejs.org...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; $raw=Invoke-RestMethod 'https://nodejs.org/dist/index.json'; $v=''; foreach($a in @($raw)){ foreach($r in @($a)){ if(($r.lts -is [string]) -and ($r.version -match '^v\d+\.\d+\.\d+$')){ $v=$r.version; break } } if($v){ break } }; if(-not $v){ $v='v22.14.0' }; Write-Host ('Downloading Node.js ' + $v + '...'); $url='https://nodejs.org/dist/' + $v + '/node-' + $v + '-x64.msi'; Invoke-WebRequest -Uri $url -OutFile \"$env:TEMP\node-lts.msi\""
if errorlevel 1 exit /b 1
echo [SETUP 1/4] Installing Node.js LTS...
msiexec /i "%TEMP%\node-lts.msi" /qn /norestart
del /f /q "%TEMP%\node-lts.msi" >nul 2>nul
call :refresh_path
exit /b 0

:install_msvc
echo.
echo [SETUP 2/4] Downloading and installing Visual Studio C++ Build Tools...
echo ^(Large download; please wait patiently without closing this window.^)
if "%HAS_WINGET%"=="1" winget install --id Microsoft.VisualStudio.2022.BuildTools -e --accept-source-agreements --accept-package-agreements --override "--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools"
call :check_msvc
if "%MSVC_OK%"=="1" exit /b 0

echo [SETUP 2/4] Downloading vs_BuildTools.exe directly from Microsoft...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri 'https://aka.ms/vs/17/release/vs_BuildTools.exe' -OutFile \"$env:TEMP\vs_BuildTools.exe\""
if errorlevel 1 exit /b 1
echo [SETUP 2/4] Installing C++ Build Tools ^(a progress window will open automatically^)...
"%TEMP%\vs_BuildTools.exe" --passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools
del /f /q "%TEMP%\vs_BuildTools.exe" >nul 2>nul
call :check_msvc
if "%MSVC_OK%"=="0" (
  echo [ERROR] Visual Studio C++ Build Tools did not finish installing.
  exit /b 1
)
exit /b 0

:install_webview2
echo.
echo [SETUP 3/4] Downloading and installing Edge WebView2 Runtime...
if "%HAS_WINGET%"=="1" winget install --id Microsoft.EdgeWebView2Runtime -e --accept-source-agreements --accept-package-agreements
call :check_webview2
if "%WV2_OK%"=="1" exit /b 0
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile \"$env:TEMP\MicrosoftEdgeWebview2Setup.exe\""
if not errorlevel 1 (
  "%TEMP%\MicrosoftEdgeWebview2Setup.exe" /silent /install
  del /f /q "%TEMP%\MicrosoftEdgeWebview2Setup.exe" >nul 2>nul
)
exit /b 0

:install_rust
echo.
echo [SETUP 4/4] Downloading and installing Rust toolchain...
powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -Uri 'https://win.rustup.rs/x86_64' -OutFile \"$env:TEMP\rustup-init.exe\""
if errorlevel 1 exit /b 1
"%TEMP%\rustup-init.exe" -y --default-toolchain stable --default-host x86_64-pc-windows-msvc --profile minimal
if errorlevel 1 (
  del /f /q "%TEMP%\rustup-init.exe" >nul 2>nul
  echo [ERROR] Rust installation failed.
  exit /b 1
)
del /f /q "%TEMP%\rustup-init.exe" >nul 2>nul
call :refresh_path
exit /b 0

:refresh_path
for /f "usebackq tokens=2*" %%A in (`reg query "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment" /v Path 2^>nul`) do set "SYS_PATH=%%B"
for /f "usebackq tokens=2*" %%A in (`reg query "HKCU\Environment" /v Path 2^>nul`) do set "USR_PATH=%%B"
set "PATH=%USERPROFILE%\.cargo\bin;%ProgramFiles%\nodejs;%SYS_PATH%;%USR_PATH%;%PATH%"
exit /b 0
