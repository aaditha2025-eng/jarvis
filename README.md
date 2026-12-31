# JARVIS: Local Desktop AI Assistant for Windows 11

> **Status:** In Development — some workflows (including live Ollama fallback when unavailable on the host machine and physical microphone capture checks) remain unverified.

A local Windows 11 desktop voice assistant featuring a Three.js amber particle HUD, speech-to-text with Voice Activity Detection (`faster-whisper`), deterministic rule-based intent routing, optional local Ollama streaming inference, Piper neural TTS, and audio-amplitude-reactive visuals.

## Notes on Repository Contents
Local model weights (`models/`), virtual environments (`venv/`), runtime logs (`logs/`), and capture media (`portfolio-media/`) are excluded via `.gitignore`. Run `setup.ps1` to download/configure local dependencies and models on your machine.

---

## Architecture & Visual Target

* **Centerpiece**: ~12,000 glowing amber particles (`THREE.Points`) with additive blending and light bloom postprocessing. Features a dense, bright golden core, a spherical filament shell, and dual tilted counter-rotating orbital rings matching the reference HUD visual.
* **Tactical HUD**: Minimalist sci-fi amber frame (`#FFB000` / `#FF7A00`) with corner brackets, right-edge tick lines, live clock, real-time CPU/RAM/Battery telemetry, stage-by-stage latency monitor, and a rotating orbital azimuth dial in the bottom-right corner.
* **Conversation Log**: Unobtrusive typing animation panel showing user input and JARVIS responses.
* **4 Dynamic Orb States**:
  1. `idle`: Slow ambient drift and gentle breathing.
  2. `listening`: Core brightens and particles contract inward.
  3. `thinking`: Accelerated spin with outer rings counter-rotating in opposite directions.
  4. `speaking`: Radial pulse waves driven by **real-time audio amplitude** (0.0 to 1.0) streamed from the backend while Piper audio plays.
  *(Manual test keys `1`, `2`, `3`, `4` switch states instantly for visual verification; `Esc` cancels).*

---

## Modular Project Layout

```
jarvis/
├── config/
│   └── config.yaml          # Unified config for LLM, STT, TTS, Hotkeys & Colors
├── backend/
│   ├── server.py            # FastAPI + WebSocket server & pipeline coordinator
│   ├── stt/
│   │   ├── __init__.py
│   │   └── whisper_engine.py # faster-whisper int8 CPU + Voice Activity Detection
│   ├── llm/
│   │   ├── __init__.py
│   │   └── ollama_client.py  # Local Ollama streaming client & sentence chunker
│   ├── tts/
│   │   ├── __init__.py
│   │   └── piper_engine.py   # Piper neural TTS & RMS audio amplitude streamer
│   └── actions/
│       ├── __init__.py
│       ├── router.py         # Rule-based intent matching & safety shield
│       └── system_actions.py # Apps, diagnostics, timers, volume & web
├── ui/
│   ├── src-tauri/           # Tauri v2 desktop runtime, system tray, & hotkeys
│   ├── src/
│   │   ├── components/      # Orb.tsx, HudOverlay.tsx, ConversationLog.tsx
│   │   ├── hooks/           # useJarvisSocket.ts
│   │   ├── App.tsx          # Main HUD layout & keybindings
│   │   └── index.css        # Amber CRT scanlines & tactical styling
├── models/
│   ├── piper/               # ONNX Piper voice models
│   └── whisper/             # faster-whisper weights
├── setup.ps1                # Automated setup script
├── run.ps1                  # One-click launcher
└── README.md
```

---

## System Requirements

- **Operating System**: Windows 11 (x64)
- **Target Hardware**: Intel i5-1340P, 16 GB RAM, Intel Iris Xe integrated GPU (no dedicated GPU required, stays under 15% CPU load)
- **Prerequisites**:
  - [Ollama for Windows](https://ollama.ai)
  - Python 3.10–3.12
  - Node.js LTS (v20+)
  - Rust & Microsoft C++ Build Tools (for Tauri)

---

## Quick Setup

Run the automated PowerShell setup script from the project root:

```powershell
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

The script will automatically:
1. Verify Python and Ollama.
2. Pull the `qwen2.5:3b` model into Ollama.
3. Create the Python virtual environment (`venv`) and install dependencies (`faster-whisper`, `piper-tts`, `fastapi`, `sounddevice`, `psutil`, etc.).
4. Download the Piper English voice model (`en_US-lessac-medium.onnx` and JSON config).
5. Pre-cache the Whisper `base.en` model (`int8` CPU).
6. Install frontend packages in `ui/`.

---

## How to Run

### Method 1: Recommended Full-Stack Launcher (`start-jarvis.ps1`)
Checks prerequisites, starts Ollama (`ollama serve`) if not running, verifies `qwen2.5:3b`, starts the Python backend and waits for readiness, and launches the native Tauri desktop HUD without spawning duplicate processes:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-jarvis.ps1
```

To safely shut down only the processes started by `start-jarvis.ps1`:
```powershell
powershell -ExecutionPolicy Bypass -File .\start-jarvis.ps1 -Stop
```

### Method 2: Legacy One-Click Launcher (`run.ps1`)
```powershell
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

### Method 3: Manual Start (Three Terminals)
**Terminal 1 (Ollama Local LLM Service):**
```powershell
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve
```
*(Ensure `qwen2.5:3b` is pulled: `& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull qwen2.5:3b`)*

**Terminal 2 (Backend):**
```powershell
.\venv\Scripts\python.exe backend/server.py
```

**Terminal 3 (HUD Desktop App):**
```powershell
cd ui
npx tauri dev
```
*(Or launch the compiled binary directly: `.\ui\src-tauri\target\debug\app.exe`, or browser-only testing via `npm run dev` at `http://localhost:5173`).*

---

## Activation & Hotkeys

- **Summon JARVIS**: Press `Ctrl + Space` anywhere in Windows. The frameless always-on-top HUD will appear and begin listening immediately.
- **Dismiss / Interrupt**: Press `Esc` (or `Ctrl + Space` again). Instantly halts any active recording, LLM stream, or voice playback and hides the overlay.
- **System Tray**: JARVIS remains active in the background system tray near the clock. Left-click the tray icon to toggle the HUD; right-click for the menu.
- **Testing Keys (while HUD is focused)**:
  - `1`: Idle state
  - `2`: Listening state
  - `3`: Thinking state (dual counter-rotating rings)
  - `4`: Speaking state (audio amplitude reactive waves)
  - `Esc`: Dismiss

---

## Configuration (`config/config.yaml`)

All system settings are strictly configured in `config/config.yaml` without hardcoded secrets:

### 1. Changing the LLM Model
```yaml
llm:
  endpoint: "http://localhost:11434"
  model: "qwen2.5:3b" # e.g. "llama3.2:3b", "phi3:mini", "mistral:7b"
```

### 2. Changing the Global Hotkey
```yaml
system:
  hotkey: "Control+Space" # e.g. "Control+Shift+J", "Alt+Space"
```

### 3. Adjusting Particle Count & Performance Mode
```yaml
system:
  performance_mode: false # Set to true to drop to 6,000 particles and disable bloom

visuals:
  particles:
    standard_count: 12000
    performance_count: 6000
    bloom_strength: 1.5
```

### 4. Customizing App Whitelist
Add any local Windows applications to `actions.whitelist_apps`:
```yaml
actions:
  whitelist_apps:
    chrome: "chrome"
    vscode: "code"
    notepad: "notepad"
    spotify: "spotify"
    explorer: "explorer"
    terminal: "wt"
    calculator: "calc"
```

---

## Local Rule-Based Actions

JARVIS checks queries through a deterministic local action router before calling the LLM:

1. **Launch Apps**: *"Open Chrome"*, *"Launch Notepad"*, *"Start VS Code"*.
2. **Time & Date**: *"What time is it?"*, *"What is today's date?"*.
3. **Diagnostics**: *"System status"*, *"Battery level"*, *"CPU usage"*.
4. **Timers & Reminders**: *"Remind me in 5 minutes to check the oven"*, *"Set a timer for 30 seconds"*. When the timer completes, JARVIS speaks aloud.
5. **Volume Control**: *"Turn up the volume"*, *"Volume down"*, *"Mute audio"*.
6. **Websites**: *"Open youtube.com"*, *"Go to github.com"*.
7. **Destructive Shield**: Any request containing destructive keywords (*delete*, *format*, *shutdown*, *rmdir*) is blocked unless explicitly confirmed.
8. **General Queries**: Any query that does not match a rule falls through to Ollama for a concise conversational reply.

---

## Observability & Latency

JARVIS logs latency at each stage to both the console and `logs/latency.log`:
- **STT**: Voice transcription duration in milliseconds.
- **LLM First Token**: Time from query submission to the first streamed token.
- **TTS First Audio**: Synthesis latency for the first sentence.
- **Total**: End-to-end turnaround time.

Click the **LATENCY METRICS** button in the HUD diagnostics panel to toggle the live breakdown display.

---

## AI-Assisted Development
This project was developed with AI assistance from Google Antigravity and Codex.

---

## Troubleshooting

- **Microphone not detected**:
  Verify Windows Privacy Settings allows desktop apps to access your microphone (*Settings > Privacy & security > Microphone*). Run `.\venv\Scripts\python.exe -c "import sounddevice as sd; print(sd.query_devices())"` to verify device IDs.
- **Ollama Connection Refused / CLI Auto-Start Error**:
  If `ollama list` reports `Failed to start: Unable to init instance`, start the headless local server directly before running CLI commands:
  `& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve`
  Then verify in PowerShell with `Invoke-RestMethod http://localhost:11434/api/tags`.
- **Voice Input Activation Note**:
  Clicking `2:L` or pressing key `2` in the HUD tests the **visual** listening state only. To trigger actual microphone recording and end-to-end voice transcription, press **`Ctrl + Space`** to dismiss and re-summon the HUD (or toggle via the Windows system tray icon), which emits `jarvis-summon` and invokes `start_listening`.
- **PowerShell Script Execution Policy**:
  If PowerShell blocks script execution, run scripts with `powershell -ExecutionPolicy Bypass -File .\setup.ps1`.
