import re
import logging
from typing import Optional
from .system_actions import SystemActions

logger = logging.getLogger("JARVIS.Router")

class ActionsRouter:
    def __init__(self, actions: SystemActions):
        self.actions = actions

    def route(self, text: str) -> Optional[str]:
        """
        Rule-based intent matching (NOT LLM-decided).
        Returns a response string if an action matches, or None to fall through to LLM.
        """
        clean = text.lower().strip()
        # Remove trailing punctuation
        clean = re.sub(r"[?!.]+$", "", clean).strip()

        if not clean:
            return None

        # 1. Safety Shield: Block destructive actions
        destructive_pattern = r"\b(delete|format|destroy|wipe|shutdown|power\s*off|restart|kill|rmdir)\b"
        if re.search(destructive_pattern, clean):
            if "confirm" not in clean:
                logger.warning(f"Blocked destructive request: '{clean}'")
                return "Destructive actions require explicit spoken confirmation. Command aborted to protect your system."

        # 2. Time & Date
        if re.search(r"\b(what('?s| is)? the (time|date)|what time is it|tell me the time|current time|what day is it)\b", clean):
            return self.actions.get_time_and_date()

        # 3. System Status
        if re.search(r"\b(system status|system diagnostic|battery level|battery status|cpu usage|ram status|how is the system)\b", clean):
            return self.actions.get_system_status()

        # 4. Timers and Reminders
        timer_match = re.search(r"\b(set a timer for|remind me in|timer for)\s+(\d+)\s*(second|seconds|sec|secs|minute|minutes|min|mins|hour|hours)\b(?:\s+(?:for|to)\s+(.*))?", clean)
        if timer_match:
            amount = int(timer_match.group(2))
            unit = timer_match.group(3)
            label = timer_match.group(4) or "your reminder"

            if "hour" in unit:
                seconds = amount * 3600
            elif "min" in unit:
                seconds = amount * 60
            else:
                seconds = amount

            return self.actions.set_timer(seconds, label)

        # 5. Open Apps (from whitelist)
        app_match = re.search(r"\b(open|launch|start|run)\s+([a-zA-Z0-9\s]+)$", clean)
        if app_match:
            candidate = app_match.group(2).strip()
            # Check if candidate is a website first
            if "." in candidate and not candidate.endswith("."):
                return self.actions.open_website(candidate)

            # Check if in app whitelist
            for key in self.actions.whitelist:
                if key == candidate or candidate.startswith(key):
                    _, msg = self.actions.open_app(key)
                    return msg

        # 6. Open Websites
        url_match = re.search(r"\b(open|go to|browse to)\s+(https?://\S+|[a-zA-Z0-9-]+\.(com|org|net|io|edu|gov|co|dev|ai)\b\S*)", clean)
        if url_match:
            url = url_match.group(2).strip()
            return self.actions.open_website(url)

        # 7. Volume Control
        if re.search(r"\b(mute|unmute|silence)\b", clean):
            return self.actions.adjust_volume("mute")
        if re.search(r"\b(volume up|increase volume|turn up( the)? volume|louder)\b", clean):
            return self.actions.adjust_volume("up")
        if re.search(r"\b(volume down|decrease volume|lower( the)? volume|quieter)\b", clean):
            return self.actions.adjust_volume("down")

        # No local action matched -> fall through to LLM
        return None
