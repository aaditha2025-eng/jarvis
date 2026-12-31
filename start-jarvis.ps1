<#
.SYNOPSIS
    Starts all required JARVIS services (Ollama, FastAPI Backend, Tauri Desktop HUD)
    in the proper dependency order and supports safe shutdown of started processes.
.PARAMETER Stop
    Stops processes started by this script (or recorded in logs/jarvis.pids.json).
#>
param(
    [switch]$Stop
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $ProjectRoot

$PidFile = Join-Path $ProjectRoot "logs\jarvis.pids.json"
$OllamaEndpoint = "http://127.0.0.1:11434"
$BackendUrl = "http://127.0.0.1:8765/openapi.json"
$RequiredModel = "qwen2.5:3b"

function Stop-JarvisProcesses {
    if (Test-Path $PidFile) {
        try {
            $pids = Get-Content $PidFile -Raw | ConvertFrom-Json
            foreach ($entry in @("app_pid", "backend_pid", "ollama_pid")) {
                $procId = $pids.$entry
                if ($procId) {
                    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
                    if ($proc) {
                        Write-Host "Stopping $entry (PID $procId)..." -ForegroundColor Yellow
                        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                    }
                }
            }
        } catch {
            Write-Warning "Could not parse PID file cleanly: $_"
        }
        Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
    } else {
        Write-Host "No active JARVIS PID file found at $PidFile." -ForegroundColor Gray
    }
}

if ($Stop) {
    Stop-JarvisProcesses
    exit 0
}

Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "          JARVIS - FULL SYSTEM LAUNCHER              " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Yellow

# 1. Verify required executables
$PythonExe = Join-Path $ProjectRoot "venv\Scripts\python.exe"
$BackendScript = Join-Path $ProjectRoot "backend\server.py"
$TauriExe = Join-Path $ProjectRoot "ui\src-tauri\target\debug\app.exe"

if (-not (Test-Path $PythonExe)) {
    Write-Error "Python virtual environment not found at $PythonExe. Run setup.ps1 first."
    exit 1
}
if (-not (Test-Path $TauriExe)) {
    Write-Error "Tauri desktop binary not found at $TauriExe. Build with 'cd ui; npx tauri build' or 'npx tauri dev'."
    exit 1
}

$OllamaExe = (Get-Command ollama -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -First 1)
if (-not $OllamaExe) {
    $DefaultOllama = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
    if (Test-Path $DefaultOllama) {
        $OllamaExe = $DefaultOllama
    }
}
if (-not $OllamaExe) {
    Write-Error "Ollama executable not found. Install via: winget install Ollama.Ollama"
    exit 1
}

$StartedPids = @{
    ollama_pid  = $null
    backend_pid = $null
    app_pid     = $null
}

try {
    # 2. Check / Start Ollama service without creating duplicates
    Write-Host "`n[1/4] Checking Ollama service at $OllamaEndpoint..." -ForegroundColor Cyan
    $ollamaRunning = $false
    try {
        Invoke-RestMethod "$OllamaEndpoint/api/tags" -TimeoutSec 2 | Out-Null
        $ollamaRunning = $true
        Write-Host "Ollama is already running." -ForegroundColor Green
    } catch {
        Write-Host "Starting Ollama daemon ('ollama serve')..." -ForegroundColor Yellow
        $ollamaProc = Start-Process -FilePath $OllamaExe -ArgumentList "serve" -WindowStyle Hidden -PassThru
        $StartedPids.ollama_pid = $ollamaProc.Id
        for ($i = 0; $i -lt 20; $i++) {
            Start-Sleep -Milliseconds 500
            try {
                Invoke-RestMethod "$OllamaEndpoint/api/tags" -TimeoutSec 2 | Out-Null
                $ollamaRunning = $true
                break
            } catch {}
        }
    }
    if (-not $ollamaRunning) {
        Write-Error "Ollama failed to respond at $OllamaEndpoint."
        exit 1
    }

    # 3. Verify configured model is available
    Write-Host "[2/4] Verifying Ollama model '$RequiredModel'..." -ForegroundColor Cyan
    $tags = Invoke-RestMethod "$OllamaEndpoint/api/tags" -TimeoutSec 5
    $hasModel = $false
    foreach ($m in $tags.models) {
        if ($m.name -eq $RequiredModel -or $m.model -eq $RequiredModel) {
            $hasModel = $true
            break
        }
    }
    if (-not $hasModel) {
        Write-Host "Model '$RequiredModel' not found locally. Pulling via Ollama..." -ForegroundColor Yellow
        & $OllamaExe pull $RequiredModel
        if ($LASTEXITCODE -ne 0) {
            Write-Error "Failed to pull $RequiredModel."
            exit 1
        }
    } else {
        Write-Host "Model '$RequiredModel' is available." -ForegroundColor Green
    }

    # 4. Check / Start Python FastAPI + WebSocket Backend
    Write-Host "[3/4] Checking JARVIS Python backend at $BackendUrl..." -ForegroundColor Cyan
    $backendReady = $false
    try {
        Invoke-RestMethod $BackendUrl -TimeoutSec 2 | Out-Null
        $backendReady = $true
        Write-Host "JARVIS backend is already running." -ForegroundColor Green
    } catch {
        Write-Host "Starting JARVIS backend server (Whisper + Piper + ActionsRouter)..." -ForegroundColor Yellow
        $backendProc = Start-Process -FilePath $PythonExe -ArgumentList "`"$BackendScript`"" -WorkingDirectory $ProjectRoot -NoNewWindow -PassThru
        $StartedPids.backend_pid = $backendProc.Id
        for ($i = 0; $i -lt 60; $i++) {
            Start-Sleep -Milliseconds 500
            try {
                Invoke-RestMethod $BackendUrl -TimeoutSec 2 | Out-Null
                $backendReady = $true
                break
            } catch {}
        }
    }
    if (-not $backendReady) {
        Write-Error "JARVIS backend failed to start within timeout. Check logs/jarvis_runtime.log."
        exit 1
    }
    Write-Host "Backend online and ready." -ForegroundColor Green

    # 5. Launch Native Tauri Desktop Application
    Write-Host "[4/4] Launching JARVIS Desktop HUD..." -ForegroundColor Cyan
    $existingApp = Get-Process -Name "app" -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $TauriExe }
    if ($existingApp) {
        Write-Host "JARVIS desktop application is already running (PID $($existingApp[0].Id))." -ForegroundColor Green
    } else {
        $appProc = Start-Process -FilePath $TauriExe -WorkingDirectory (Split-Path $TauriExe -Parent) -PassThru
        $StartedPids.app_pid = $appProc.Id
        Write-Host "JARVIS Desktop HUD launched (PID $($appProc.Id))." -ForegroundColor Green
    }

    New-Item -ItemType Directory -Force -Path (Join-Path $ProjectRoot "logs") | Out-Null
    $StartedPids | ConvertTo-Json | Set-Content $PidFile -Encoding UTF8

    Write-Host "`n=====================================================" -ForegroundColor Green
    Write-Host "  JARVIS IS ONLINE AND READY FOR VOICE COMMANDS      " -ForegroundColor Green
    Write-Host "=====================================================" -ForegroundColor Green
    Write-Host "To safely stop services started by this launcher, run:" -ForegroundColor Yellow
    Write-Host "  powershell -ExecutionPolicy Bypass -File .\start-jarvis.ps1 -Stop" -ForegroundColor White
} catch {
    Write-Error "Startup failed: $_"
    $StartedPids | ConvertTo-Json | Set-Content $PidFile -Encoding UTF8
    Stop-JarvisProcesses
    exit 1
}
