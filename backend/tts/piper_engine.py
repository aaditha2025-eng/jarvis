import time
import queue
import logging
import threading
import numpy as np
import sounddevice as sd
import piper
from typing import Optional, Callable

logger = logging.getLogger("JARVIS.TTS")

class PiperEngine:
    def __init__(self, model_path: str = "models/piper/en_US-lessac-medium.onnx", config_path: str = "models/piper/en_US-lessac-medium.onnx.json"):
        logger.info(f"Loading Piper voice from {model_path}...")
        self.voice = piper.PiperVoice.load(model_path, config_path)
        self.sample_rate = self.voice.config.sample_rate
        logger.info(f"Piper TTS initialized successfully. Sample rate: {self.sample_rate}Hz")

    def synthesize_sentence(self, text: str) -> Optional[np.ndarray]:
        """
        Synthesizes a single sentence to a float32 numpy array.
        """
        if not text or not text.strip():
            return None
        try:
            chunks = list(self.voice.synthesize(text.strip()))
            if not chunks:
                return None
            audio_arrays = [c.audio_float_array for c in chunks]
            return np.concatenate(audio_arrays, axis=0)
        except Exception as e:
            logger.error(f"TTS synthesis error for '{text}': {e}")
            return None

    def play_audio_with_amplitude(
        self,
        audio_data: np.ndarray,
        amplitude_callback: Optional[Callable[[float], None]] = None,
        cancel_event: Optional[threading.Event] = None
    ):
        """
        Plays audio array in blocks and streams normalized RMS amplitude (0.0 to 1.0)
        via amplitude_callback at ~40Hz for driving the 3D glowing amber Orb.
        """
        if audio_data is None or len(audio_data) == 0:
            return

        # 40ms block size
        block_size = int(self.sample_rate * 0.04)
        total_samples = len(audio_data)
        current_idx = 0

        try:
            with sd.OutputStream(samplerate=self.sample_rate, channels=1, dtype='float32') as stream:
                while current_idx < total_samples:
                    if cancel_event and cancel_event.is_set():
                        logger.info("Speech playback cancelled.")
                        break

                    end_idx = min(current_idx + block_size, total_samples)
                    block = audio_data[current_idx:end_idx]

                    # Pad final block if needed
                    if len(block) < block_size:
                        padded_block = np.zeros(block_size, dtype='float32')
                        padded_block[:len(block)] = block
                        block = padded_block

                    # Calculate live amplitude (RMS normalized to 0.0 - 1.0)
                    rms = np.sqrt(np.mean(block ** 2))
                    amp = float(np.clip(rms * 4.2, 0.0, 1.0))

                    if amplitude_callback:
                        amplitude_callback(amp)

                    stream.write(block)
                    current_idx = end_idx

        except Exception as e:
            logger.error(f"Audio playback error: {e}")
        finally:
            if amplitude_callback:
                amplitude_callback(0.0)
