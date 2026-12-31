import os
import sys

# Ensure project root is in sys.path
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

import time
import yaml
import psutil
import asyncio
import logging
import threading
from typing import Set
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from backend.stt.whisper_engine import WhisperEngine
from backend.llm.ollama_client import OllamaClient
from backend.tts.piper_engine import PiperEngine
from backend.actions.router import ActionsRouter
from backend.actions.system_actions import SystemActions

# Configure logging
LOGS_DIR = os.path.join(PROJECT_ROOT, "logs")
os.makedirs(LOGS_DIR, exist_ok=True)
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[
        logging.StreamHandler(sys.stdout),
        logging.FileHandler(os.path.join(LOGS_DIR, "jarvis_runtime.log"), mode="a", encoding="utf-8")
    ]
)
logger = logging.getLogger("JARVIS.Server")
latency_logger = logging.getLogger("JARVIS.Latency")
latency_file_handler = logging.FileHandler(os.path.join(LOGS_DIR, "latency.log"), mode="a", encoding="utf-8")
latency_file_handler.setFormatter(logging.Formatter("%(asctime)s - %(message)s"))
latency_logger.addHandler(latency_file_handler)

# Load Unified Configuration
CONFIG_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "config", "config.yaml")
with open(CONFIG_PATH, "r", encoding="utf-8") as f:
    config = yaml.safe_load(f)

app = FastAPI(title="JARVIS Backend")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ConnectionManager:
    def __init__(self):
        self.active_connections: Set[WebSocket] = set()

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.add(websocket)
        logger.info(f"WebSocket client connected. Total clients: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        self.active_connections.discard(websocket)
        logger.info(f"WebSocket client disconnected. Total clients: {len(self.active_connections)}")

    async def broadcast(self, message: dict):
        if not self.active_connections:
            return
        dead = []
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                dead.append(connection)
        for d in dead:
            self.active_connections.discard(d)

manager = ConnectionManager()

# Global Engine Instances
whisper_engine: WhisperEngine = None
ollama_client: OllamaClient = None
piper_engine: PiperEngine = None
actions_router: ActionsRouter = None
system_actions: SystemActions = None

current_cancel_event = threading.Event()
pipeline_lock = asyncio.Lock()
server_loop: asyncio.AbstractEventLoop = None

def trigger_spoken_reminder(message: str):
    """
    Called by SystemActions when an asynchronous timer expires.
    """
    logger.info(f"Triggering spoken reminder: {message}")
    if server_loop and server_loop.is_running():
        asyncio.run_coroutine_threadsafe(handle_spoken_output(message), server_loop)

@app.on_event("startup")
async def startup_event():
    global whisper_engine, ollama_client, piper_engine, actions_router, system_actions, server_loop
    server_loop = asyncio.get_running_loop()

    logger.info("Initializing JARVIS engines from config...")
    system_actions = SystemActions(
        whitelist=config["actions"]["whitelist_apps"],
        reminder_callback=trigger_spoken_reminder
    )
    actions_router = ActionsRouter(actions=system_actions)

    whisper_root = os.path.join(PROJECT_ROOT, "models", "whisper")
    whisper_engine = WhisperEngine(
        model_size=config["stt"]["model_size"],
        device=config["stt"]["device"],
        compute_type=config["stt"]["compute_type"],
        download_root=whisper_root
    )

    ollama_client = OllamaClient(
        endpoint=config["llm"]["endpoint"],
        model=config["llm"]["model"],
        system_prompt=config["llm"]["system_prompt"]
    )

    tts_model = config["tts"]["model_path"]
    if not os.path.isabs(tts_model):
        tts_model = os.path.join(PROJECT_ROOT, tts_model)
    tts_config = config["tts"]["config_path"]
    if not os.path.isabs(tts_config):
        tts_config = os.path.join(PROJECT_ROOT, tts_config)

    piper_engine = PiperEngine(
        model_path=tts_model,
        config_path=tts_config
    )

    # Start background telemetry broadcaster
    asyncio.create_task(telemetry_broadcaster())
    logger.info("All JARVIS engines online and ready.")

async def telemetry_broadcaster():
    """
    Broadcasts live CPU, RAM, and Battery statistics to UI every 1.5s.
    """
    while True:
        try:
            cpu = psutil.cpu_percent(interval=None)
            ram = psutil.virtual_memory().percent
            battery = psutil.sensors_battery()
            battery_pct = battery.percent if battery else 100
            is_charging = battery.power_plugged if battery else True

            await manager.broadcast({
                "type": "telemetry",
                "cpu": cpu,
                "ram": ram,
                "battery": battery_pct,
                "is_charging": is_charging
            })
        except Exception as e:
            logger.debug(f"Telemetry broadcast error: {e}")
        await asyncio.sleep(1.5)

async def handle_spoken_output(text: str):
    """
    Speaks a single text block (e.g. for reminders or local actions) and streams amplitude to orb.
    """
    async with pipeline_lock:
        await manager.broadcast({"type": "state", "state": "speaking"})
        await manager.broadcast({"type": "transcript_complete", "text": text})

        loop = asyncio.get_running_loop()
        cancel_event = threading.Event()

        def amp_callback(amp: float):
            asyncio.run_coroutine_threadsafe(
                manager.broadcast({"type": "amplitude", "value": amp}),
                loop
            )

        def run_tts():
            audio = piper_engine.synthesize_sentence(text)
            if audio is not None:
                piper_engine.play_audio_with_amplitude(audio, amp_callback, cancel_event)

        await loop.run_in_executor(None, run_tts)
        await manager.broadcast({"type": "state", "state": "idle"})
        await manager.broadcast({"type": "amplitude", "value": 0.0})

async def execute_voice_pipeline():
    """
    Executes the End-to-End Voice Pipeline:
    1. Listen to mic & VAD
    2. Transcribe with Whisper
    3. Match local actions
    4. If no action matched, stream from Ollama and synthesize with Piper sentence-by-sentence
    5. Stream live audio amplitude to Orb
    6. Measure & log stage latencies
    """
    global current_cancel_event
    current_cancel_event.clear()
    cancel_event = current_cancel_event

    total_start = time.perf_counter()
    stt_latency_ms = 0.0
    llm_first_token_ms = 0.0
    tts_first_audio_ms = 0.0

    async with pipeline_lock:
        try:
            # Stage 1: Listening
            await manager.broadcast({"type": "state", "state": "listening"})
            await manager.broadcast({"type": "reset"})

            loop = asyncio.get_running_loop()
            user_text, stt_latency_ms = await loop.run_in_executor(
                None, whisper_engine.listen_and_transcribe, cancel_event
            )

            if cancel_event.is_set() or not user_text.strip():
                logger.info("Pipeline cancelled or no speech detected.")
                await manager.broadcast({"type": "state", "state": "idle"})
                return

            # Stage 2: Thinking & Intent Check
            await manager.broadcast({"type": "state", "state": "thinking"})
            await manager.broadcast({"type": "transcript_user", "text": user_text})

            # Check rule-based local actions
            action_reply = actions_router.route(user_text)

            def amp_callback(amp: float):
                asyncio.run_coroutine_threadsafe(
                    manager.broadcast({"type": "amplitude", "value": amp}),
                    loop
                )

            if action_reply:
                # Local action matched!
                logger.info(f"Local action matched: '{action_reply}'")
                await manager.broadcast({"type": "transcript_complete", "text": action_reply})
                await manager.broadcast({"type": "state", "state": "speaking"})

                tts_start = time.perf_counter()
                audio = await loop.run_in_executor(None, piper_engine.synthesize_sentence, action_reply)
                tts_first_audio_ms = (time.perf_counter() - tts_start) * 1000.0

                if audio is not None:
                    await loop.run_in_executor(
                        None, piper_engine.play_audio_with_amplitude, audio, amp_callback, cancel_event
                    )
            else:
                # LLM Fall-Through: Stream from Ollama + Piper sentence synthesis
                logger.info(f"Routing to Ollama: '{user_text}'")
                llm_start = time.perf_counter()
                first_token_recorded = False

                def on_token_callback(token: str):
                    nonlocal first_token_recorded, llm_first_token_ms
                    if not first_token_recorded:
                        first_token_recorded = True
                        llm_first_token_ms = (time.perf_counter() - llm_start) * 1000.0

                    asyncio.run_coroutine_threadsafe(
                        manager.broadcast({"type": "transcript_stream", "token": token}),
                        loop
                    )

                full_reply = []
                first_tts = True

                for sentence in ollama_client.stream_chat(user_text, on_token=on_token_callback, cancel_event=cancel_event):
                    if cancel_event.is_set():
                        break

                    full_reply.append(sentence)
                    await manager.broadcast({"type": "state", "state": "speaking"})

                    tts_syn_start = time.perf_counter()
                    audio = await loop.run_in_executor(None, piper_engine.synthesize_sentence, sentence)

                    if first_tts:
                        first_tts = False
                        tts_first_audio_ms = (time.perf_counter() - tts_syn_start) * 1000.0

                    if audio is not None and not cancel_event.is_set():
                        await loop.run_in_executor(
                            None, piper_engine.play_audio_with_amplitude, audio, amp_callback, cancel_event
                        )

                await manager.broadcast({"type": "transcript_complete", "text": " ".join(full_reply)})

            # Total latency calculation & Logging
            total_elapsed_ms = (time.perf_counter() - total_start) * 1000.0
            latency_report = (
                f"LATENCY STAGES: STT={stt_latency_ms:.1f}ms | "
                f"LLM First Token={llm_first_token_ms:.1f}ms | "
                f"TTS First Audio={tts_first_audio_ms:.1f}ms | "
                f"Total={total_elapsed_ms:.1f}ms"
            )
            logger.info(latency_report)
            latency_logger.info(latency_report)

            await manager.broadcast({
                "type": "latency",
                "stt_ms": round(stt_latency_ms),
                "llm_first_token_ms": round(llm_first_token_ms),
                "tts_first_audio_ms": round(tts_first_audio_ms),
                "total_ms": round(total_elapsed_ms)
            })

        except Exception as e:
            logger.error(f"Error during voice pipeline execution: {e}", exc_info=True)
        finally:
            await manager.broadcast({"type": "state", "state": "idle"})
            await manager.broadcast({"type": "amplitude", "value": 0.0})

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "start_listening":
                logger.info("Client requested start_listening")
                asyncio.create_task(execute_voice_pipeline())

            elif msg_type == "cancel":
                logger.info("Client requested cancel")
                current_cancel_event.set()
                await manager.broadcast({"type": "state", "state": "idle"})
                await manager.broadcast({"type": "amplitude", "value": 0.0})

            elif msg_type == "set_state":
                new_state = data.get("state", "idle")
                await manager.broadcast({"type": "state", "state": new_state})

    except WebSocketDisconnect:
        manager.disconnect(websocket)
    except Exception as e:
        logger.error(f"WebSocket error: {e}")
        manager.disconnect(websocket)

if __name__ == "__main__":
    import uvicorn
    host = config["system"]["server_host"]
    port = config["system"]["server_port"]
    logger.info(f"Starting JARVIS Server on http://{host}:{port}")
    uvicorn.run(app, host=host, port=port, log_level="warning")
