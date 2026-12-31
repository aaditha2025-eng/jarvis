import os
import re
import time
import psutil
import asyncio
import logging
import datetime
import webbrowser
import subprocess
from typing import Optional, Callable

logger = logging.getLogger("JARVIS.Actions")

class SystemActions:
    def __init__(self, whitelist: dict[str, str], reminder_callback: Optional[Callable[[str], None]] = None):
        self.whitelist = whitelist
        self.reminder_callback = reminder_callback
        self.active_timers = []

    def get_time_and_date(self) -> str:
        now = datetime.datetime.now()
        time_str = now.strftime("%I:%M %p").lstrip("0")
        date_str = now.strftime("%A, %B %d, %Y")
        return f"It is currently {time_str} on {date_str}."

    def get_system_status(self) -> str:
        cpu = psutil.cpu_percent(interval=0.1)
        ram = psutil.virtual_memory().percent
        battery = psutil.sensors_battery()
        
        status_msg = f"System load is {cpu:.0f} percent, with {ram:.0f} percent RAM utilized."
        if battery:
            charging_str = "charging" if battery.power_plugged else "discharging"
            status_msg += f" Battery is at {battery.percent:.0f} percent and {charging_str}."
        return status_msg

    def open_app(self, app_key: str) -> tuple[bool, str]:
        normalized = app_key.lower().strip()
        cmd = self.whitelist.get(normalized)
        if not cmd:
            for k, v in self.whitelist.items():
                if k in normalized or normalized in k:
                    cmd = v
                    break

        if not cmd:
            return False, f"I am not authorized to launch '{app_key}'. It is not on the whitelist."

        try:
            logger.info(f"Launching whitelisted application: {cmd}")
            subprocess.Popen(cmd, shell=True)
            return True, f"Opening {app_key} now."
        except Exception as e:
            logger.error(f"Failed to open app {cmd}: {e}")
            return False, f"Unable to open {app_key}."

    def open_website(self, url: str) -> str:
        if not url.startswith("http://") and not url.startswith("https://"):
            target = "https://" + url
        else:
            target = url
        try:
            webbrowser.open(target)
            domain = re.sub(r"https?://(www\.)?", "", target).split("/")[0]
            return f"Opening {domain} in your browser."
        except Exception as e:
            logger.error(f"Failed to open website: {e}")
            return "Unable to open the requested website."

    def adjust_volume(self, intent: str, value: Optional[int] = None) -> str:
        """
        Adjusts Windows master volume or mute state.
        """
        try:
            import ctypes
            # Virtual key codes for multimedia keys
            VK_VOLUME_MUTE = 0xAD
            VK_VOLUME_DOWN = 0xAE
            VK_VOLUME_UP = 0xAF

            if intent == "mute" or intent == "unmute":
                ctypes.windll.user32.keybd_event(VK_VOLUME_MUTE, 0, 0, 0)
                ctypes.windll.user32.keybd_event(VK_VOLUME_MUTE, 0, 2, 0)
                return "Audio toggled."
            elif intent == "up":
                for _ in range(5):
                    ctypes.windll.user32.keybd_event(VK_VOLUME_UP, 0, 0, 0)
                    ctypes.windll.user32.keybd_event(VK_VOLUME_UP, 0, 2, 0)
                return "Increasing master volume."
            elif intent == "down":
                for _ in range(5):
                    ctypes.windll.user32.keybd_event(VK_VOLUME_DOWN, 0, 0, 0)
                    ctypes.windll.user32.keybd_event(VK_VOLUME_DOWN, 0, 2, 0)
                return "Decreasing master volume."
            else:
                return "Volume command acknowledged."
        except Exception as e:
            logger.error(f"Volume adjustment error: {e}")
            return "Volume control is currently unavailable."

    def set_timer(self, seconds: int, label: str) -> str:
        async def timer_coro(delay: int, msg: str):
            await asyncio.sleep(delay)
            logger.info(f"Timer finished: {msg}")
            if self.reminder_callback:
                self.reminder_callback(f"Attention sir, your timer for {msg} is complete.")

        # Schedule asynchronous timer task in the running loop
        try:
            loop = asyncio.get_running_loop()
            task = loop.create_task(timer_coro(seconds, label))
            self.active_timers.append(task)
        except RuntimeError:
            pass

        mins = seconds // 60
        secs = seconds % 60
        time_desc = f"{mins} minute{'s' if mins != 1 else ''}" if mins > 0 else f"{secs} seconds"
        return f"Timer set for {time_desc}."
