import time
import queue
import logging
import threading
import numpy as np
import sounddevice as sd
from faster_whisper import WhisperModel

logger = logging.getLogger("JARVIS.STT")

class WhisperEngine:
    def __init__(self, model_size: str = "base.en", device: str = "cpu", compute_type: str = "int8", download_root: str = "models/whisper"):
        logger.info(f"Loading faster-whisper model '{model_size}' on {device} ({compute_type})...")
        self.sample_rate = 16000
        self.chunk_duration = 0.05  # 50ms chunks
        self.chunk_samples = int(self.sample_rate * self.chunk_duration)
        self.energy_threshold = 0.018
        self.silence_limit = 1.2    # seconds of silence to stop recording

        self.model = WhisperModel(
            model_size_or_path=model_size,
            device=device,
            compute_type=compute_type,
            download_root=download_root
        )
        logger.info("Whisper engine initialized successfully.")

    def wake_word_hook(self, pcm_chunk: np.ndarray) -> bool:
        """
        Later-ready hook for 'Hey Jarvis' wake word (openWakeWord).
        Not active yet as requested.
        """
        # Placeholder for openWakeWord inference
        return False

    def listen_and_transcribe(self, cancel_event: threading.Event = None, max_duration: float = 15.0) -> tuple[str, float]:
        """
        Records microphone audio with Voice Activity Detection (VAD) until silence is detected.
        Transcribes the speech using faster-whisper and returns (transcript, stt_latency_ms).
        """
        q = queue.Queue()

        def audio_callback(indata, frames, time_info, status):
            if status:
                logger.warning(f"Audio input status: {status}")
            q.put(indata[:, 0].copy())

        audio_buffer = []
        speech_started = False
        silence_start = None
        start_time = time.time()

        logger.info("Listening for voice input...")
        with sd.InputStream(samplerate=self.sample_rate, channels=1, dtype='float32',
                            blocksize=self.chunk_samples, callback=audio_callback):
            while True:
                if cancel_event and cancel_event.is_set():
                    logger.info("Listening cancelled by user.")
                    return "", 0.0

                if time.time() - start_time > max_duration:
                    logger.info("Max listening duration reached.")
                    break

                try:
                    chunk = q.get(timeout=0.1)
                except queue.Empty:
                    continue

                # Later-ready wake word hook
                if self.wake_word_hook(chunk):
                    logger.info("Wake word detected via hook.")

                rms = np.sqrt(np.mean(chunk ** 2))
                audio_buffer.append(chunk)

                if rms > self.energy_threshold:
                    if not speech_started:
                        speech_started = True
                        logger.info("Speech detected, recording...")
                    silence_start = None
                elif speech_started:
                    if silence_start is None:
                        silence_start = time.time()
                    elif time.time() - silence_start >= self.silence_limit:
                        logger.info("End of speech detected (silence limit reached).")
                        break

        if not audio_buffer or not speech_started:
            return "", 0.0

        # Concatenate audio chunks
        full_audio = np.concatenate(audio_buffer, axis=0)

        # Transcribe audio with faster-whisper
        stt_start = time.perf_counter()
        segments, _ = self.model.transcribe(
            full_audio,
            beam_size=1,
            language="en",
            temperature=0.0,
            vad_filter=True
        )
        transcript = " ".join([seg.text.strip() for seg in segments]).strip()
        stt_latency_ms = (time.perf_counter() - stt_start) * 1000.0

        logger.info(f"Transcribed ({stt_latency_ms:.1f}ms): '{transcript}'")
        return transcript, stt_latency_ms
