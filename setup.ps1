# =====================================================================
# JARVIS - Windows 11 Automated Setup Script
# =====================================================================
$ErrorActionPreference = "Stop"

Write-Host "=====================================================" -ForegroundColor Yellow
Write-Host "         JARVIS - Local AI Assistant Setup           " -ForegroundColor Yellow
Write-Host "=====================================================" -ForegroundColor Yellow

# 1. Check Python
Write-Host "`n[1/6] Checking Python installation..." -ForegroundColor Cyan
if (Get-Command python -ErrorAction SilentlyContinue) {
    $pyVer = python --version
    Write-Host "Found: $pyVer" -ForegroundColor Green
} else {
    Write-Host "Python not found. Attempting install via winget..." -ForegroundColor Yellow
    winget install Python.Python.3.11 --accept-source-agreements --accept-package-agreements
}

# 2. Check Ollama & Pull Model
Write-Host "`n[2/6] Checking Ollama installation..." -ForegroundColor Cyan
$ollamaCmd = Get-Command ollama -ErrorAction SilentlyContinue
if (-not $ollamaCmd -and (Test-Path "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe")) {
    $env:Path += ";$env:LOCALAPPDATA\Programs\Ollama"
    $ollamaCmd = "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"
}

if ($ollamaCmd) {
    Write-Host "Ollama found. Pulling qwen2.5:3b..." -ForegroundColor Green
    & $ollamaCmd pull qwen2.5:3b
} else {
    Write-Host "ERROR: Ollama is not installed. Please download it from https://ollama.ai and run this script again." -ForegroundColor Red
    exit 1
}

# 3. Virtual Environment & Dependencies
Write-Host "`n[3/6] Setting up Python virtual environment..." -ForegroundColor Cyan
if (-not (Test-Path "venv")) {
    python -m venv venv
    Write-Host "Created virtual environment 'venv'." -ForegroundColor Green
} else {
    Write-Host "Virtual environment 'venv' already exists." -ForegroundColor Green
}

Write-Host "Installing Python backend dependencies..." -ForegroundColor Cyan
& ".\venv\Scripts\pip.exe" install --upgrade pip
& ".\venv\Scripts\pip.exe" install fastapi "uvicorn[standard]" websockets faster-whisper sounddevice numpy pyyaml psutil requests piper-tts
Write-Host "Python dependencies installed successfully." -ForegroundColor Green

# 4. Download Piper Voice Model
Write-Host "`n[4/6] Verifying Piper Voice Model..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "models\piper" | Out-Null
$voiceBase = "https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_US/lessac/medium/en_US-lessac-medium"
$onnxPath = "models\piper\en_US-lessac-medium.onnx"
$jsonPath = "models\piper\en_US-lessac-medium.onnx.json"

if (-not (Test-Path $onnxPath)) {
    Write-Host "Downloading Piper voice ONNX model (~63MB)..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri "$voiceBase.onnx" -OutFile $onnxPath
}
if (-not (Test-Path $jsonPath)) {
    Write-Host "Downloading Piper voice configuration JSON..." -ForegroundColor Yellow
    Invoke-WebRequest -Uri "$voiceBase.onnx.json" -OutFile $jsonPath
}
Write-Host "Piper voice model ready at $onnxPath." -ForegroundColor Green

# 5. Pre-cache Whisper STT Base.en Model
Write-Host "`n[5/6] Pre-caching faster-whisper base.en model..." -ForegroundColor Cyan
& ".\venv\Scripts\python.exe" -c "from faster_whisper import WhisperModel; WhisperModel('base.en', device='cpu', compute_type='int8', download_root='models/whisper')"
Write-Host "Whisper model cached at models/whisper." -ForegroundColor Green

# 6. Install Frontend Dependencies
Write-Host "`n[6/6] Installing UI frontend packages..." -ForegroundColor Cyan
if (Test-Path "ui") {
    Push-Location ui
    cmd.exe /c "npm install"
    Pop-Location
    Write-Host "Frontend dependencies ready." -ForegroundColor Green
}

Write-Host "`n=====================================================" -ForegroundColor Green
Write-Host "   JARVIS SETUP COMPLETE! READY TO LAUNCH.           " -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "To start the assistant:" -ForegroundColor Yellow
Write-Host "1. Backend: .\venv\Scripts\python.exe backend/server.py" -ForegroundColor White
Write-Host "2. UI:      cd ui; npm run dev  (or npx tauri dev)" -ForegroundColor White
