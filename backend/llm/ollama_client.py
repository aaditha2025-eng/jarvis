import json
import time
import requests
import logging
from typing import Generator, Callable, Optional

logger = logging.getLogger("JARVIS.LLM")

class OllamaClient:
    def __init__(self, endpoint: str = "http://localhost:11434", model: str = "qwen2.5:3b", system_prompt: str = ""):
        self.endpoint = endpoint.rstrip("/")
        self.model = model
        self.system_prompt = system_prompt or (
            "You are JARVIS, a calm, concise, and slightly formal AI assistant for Windows 11. "
            "Respond in maximum 2 sentences unless the user explicitly asks for more detail. "
            "Maintain composure, high intelligence, and prompt assistance."
        )

    def stream_chat(
        self,
        prompt: str,
        on_token: Optional[Callable[[str], None]] = None,
        cancel_event: Optional[any] = None
    ) -> Generator[str, None, float]:
        """
        Streams response from Ollama token by token.
        Calls `on_token(token)` for live UI updates.
        Yields complete sentences for pipelined TTS synthesis.
        Returns first_token_latency_ms.
        """
        url = f"{self.endpoint}/api/generate"
        payload = {
            "model": self.model,
            "system": self.system_prompt,
            "prompt": prompt,
            "stream": True,
            "options": {
                "temperature": 0.5,
                "top_p": 0.9,
                "num_predict": 120
            }
        }

        start_time = time.perf_counter()
        first_token_time = None
        current_sentence = []
        sentence_endings = {".", "!", "?", "\n"}

        logger.info(f"Querying Ollama ({self.model}) with prompt: '{prompt}'")
        try:
            with requests.post(url, json=payload, stream=True, timeout=15) as response:
                response.raise_for_status()
                for line in response.iter_lines():
                    if cancel_event and cancel_event.is_set():
                        logger.info("LLM stream cancelled by user.")
                        break

                    if not line:
                        continue

                    try:
                        data = json.loads(line.decode("utf-8"))
                    except Exception:
                        continue

                    token = data.get("response", "")
                    if token:
                        if first_token_time is None:
                            first_token_time = time.perf_counter()
                            latency_ms = (first_token_time - start_time) * 1000.0
                            logger.info(f"First token received in {latency_ms:.1f}ms")

                        if on_token:
                            on_token(token)

                        current_sentence.append(token)

                        # Check if token completed a sentence
                        if any(p in token for p in sentence_endings):
                            full_sentence = "".join(current_sentence).strip()
                            # Avoid yielding very short punctuation-only fragments
                            if len(full_sentence) > 3:
                                yield full_sentence
                                current_sentence = []

                    if data.get("done", False):
                        break

            # Yield any trailing text as final sentence
            trailing = "".join(current_sentence).strip()
            if trailing:
                yield trailing

        except Exception as e:
            logger.error(f"Error streaming from Ollama: {e}")
            yield "I apologize, sir. I encountered a communication error with my local cognitive engine."

        total_first_latency = ((first_token_time or time.perf_counter()) - start_time) * 1000.0
        return total_first_latency
