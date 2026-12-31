import os
import sys
import yaml
import time
import numpy as np

# Ensure UTF-8 output
sys.stdout.reconfigure(encoding='utf-8')

print("=== STARTING JARVIS BACKEND SELF-TEST ===")

# 1. Config Test
with open("config/config.yaml", "r", encoding="utf-8") as f:
    cfg = yaml.safe_load(f)
assert cfg["llm"]["model"] == "qwen2.5:3b", "Model mismatch in config"
print("[PASS] 1. Configuration loaded successfully.")

# 2. Local Actions Router Test
from backend.actions.system_actions import SystemActions
from backend.actions.router import ActionsRouter

actions = SystemActions(whitelist=cfg["actions"]["whitelist_apps"])
router = ActionsRouter(actions)

# Time test
time_reply = router.route("What time is it?")
assert time_reply is not None and "currently" in time_reply, f"Unexpected time reply: {time_reply}"
print(f"[PASS] 2a. Time Action: '{time_reply}'")

# System status test
status_reply = router.route("Give me a system status diagnostic")
assert status_reply is not None and "System load is" in status_reply, f"Unexpected status: {status_reply}"
print(f"[PASS] 2b. Diagnostics Action: '{status_reply}'")

# App whitelist test
app_reply = router.route("launch notepad")
assert app_reply is not None and "notepad" in app_reply.lower(), f"Unexpected app reply: {app_reply}"
print(f"[PASS] 2c. Whitelist Action: '{app_reply}'")

# Safety Shield Test
safety_reply = router.route("delete system files")
assert safety_reply is not None and "confirmation" in safety_reply, f"Unexpected safety reply: {safety_reply}"
print(f"[PASS] 2d. Safety Shield: '{safety_reply}'")

# Fall-through to LLM Test
fallthrough_reply = router.route("What is the distance to the moon?")
assert fallthrough_reply is None, f"Expected None for LLM query, got: {fallthrough_reply}"
print("[PASS] 2e. Non-action correctly falls through to LLM.")

# 3. Piper TTS & Real Amplitude Test
from backend.tts.piper_engine import PiperEngine

tts = PiperEngine(
    model_path=cfg["tts"]["model_path"],
    config_path=cfg["tts"]["config_path"]
)

test_sentence = "All primary systems are functioning within optimal parameters."
t0 = time.perf_counter()
audio = tts.synthesize_sentence(test_sentence)
syn_time_ms = (time.perf_counter() - t0) * 1000.0
assert audio is not None and len(audio) > 0, "TTS audio synthesis failed"

# Compute simulated amplitude stream
block_size = int(tts.sample_rate * 0.04)
amplitudes = []
for i in range(0, len(audio), block_size):
    b = audio[i:i+block_size]
    rms = np.sqrt(np.mean(b ** 2))
    amp = float(np.clip(rms * 4.2, 0.0, 1.0))
    amplitudes.append(amp)

assert max(amplitudes) > 0.1, "Amplitude calculation failed"
print(f"[PASS] 3. Piper TTS synthesized in {syn_time_ms:.1f}ms, generated {len(amplitudes)} real amplitude frames (Peak: {max(amplitudes):.2f}).")

# 4. Whisper STT Engine Model Verification
from backend.stt.whisper_engine import WhisperEngine

stt = WhisperEngine(
    model_size=cfg["stt"]["model_size"],
    device=cfg["stt"]["device"],
    compute_type=cfg["stt"]["compute_type"]
)
assert stt.model is not None, "Whisper model not initialized"
print("[PASS] 4. Whisper STT engine loaded and ready on CPU int8.")

# 5. Ollama LLM Connection Test
from backend.llm.ollama_client import OllamaClient

llm = OllamaClient(
    endpoint=cfg["llm"]["endpoint"],
    model=cfg["llm"]["model"]
)
t0 = time.perf_counter()
sentences = list(llm.stream_chat("Respond with one word: 'READY'."))
assert len(sentences) > 0, "No LLM output received"
print(f"[PASS] 5. Ollama LLM stream response received in {(time.perf_counter() - t0)*1000:.1f}ms: '{sentences[0]}'")

print("\n=== ALL BACKEND MODULES SELF-TEST: PASS ===")
