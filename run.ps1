# =====================================================================
# JARVIS - One-Click Launcher for Windows 11
# =====================================================================
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "                STARTING JARVIS                      " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Yellow

# 1. Start Python Backend Server
Write-Host "Starting JARVIS Backend Server..." -ForegroundColor Cyan
$backendPython = Join-Path $scriptDir "venv\Scripts\python.exe"
$backendScript = Join-Path $scriptDir "backend\server.py"

$backendProcess = Start-Process -FilePath $backendPython -ArgumentList "`"$backendScript`"" -PassThru -NoNewWindow
Start-Sleep -Seconds 3

# 2. Start Desktop HUD
Write-Host "Launching JARVIS Desktop HUD..." -ForegroundColor Green
$appExe = Join-Path $scriptDir "ui\src-tauri\target\debug\app.exe"

try {
    & "$appExe"
} finally {
    Write-Host "`nStopping JARVIS Backend..." -ForegroundColor Red
    if ($backendProcess -and -not $backendProcess.HasExited) {
        Stop-Process -Id $backendProcess.Id -Force
    }
}
