import React, { useState, useEffect } from 'react';
import type { OrbState } from './Orb';

interface HudOverlayProps {
  state: OrbState;
  onStateChange: (state: OrbState) => void;
  telemetry: {
    cpu: number;
    ram: number;
    battery: number;
    isCharging?: boolean;
  };
  latency?: {
    sttMs?: number;
    llmFirstTokenMs?: number;
    ttsFirstAudioMs?: number;
    totalMs?: number;
  };
  performanceMode: boolean;
  onTogglePerformance: () => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  state,
  onStateChange,
  telemetry,
  latency,
  performanceMode,
  onTogglePerformance,
}) => {
  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');
  const [showLatency, setShowLatency] = useState<boolean>(true);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
      setCurrentDate(
        now.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' }).toUpperCase()
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="hud-overlay pointer-events-none select-none absolute inset-0 z-30 flex flex-col justify-between p-6">
      {/* ================= TOP HUD BAR ================= */}
      <header className="flex flex-col gap-1 w-full">
        <div className="flex justify-between items-center text-xs tracking-widest text-[#FFB000]">
          <div className="flex items-center gap-3">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FFB000] shadow-[0_0_8px_#FFB000] animate-pulse" />
            <span className="font-bold tracking-wider">JARVIS // CORE SYSTEM</span>
            <span className="text-[#FF7A00] opacity-80 text-[10px] hidden sm:inline">PROTOCOL: MARK-85</span>
            <span className="text-[#FFB000] bg-[#FFB000]/10 border border-[#FFB000]/40 px-1.5 py-0.5 rounded text-[9px]">
              SYS ONLINE
            </span>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <span className="text-[#FF7A00] opacity-80 hidden md:inline">{currentDate}</span>
            <span className="font-mono text-[#FFB000] tracking-widest bg-black/60 px-2 py-0.5 border border-[#FFB000]/30 rounded">
              {currentTime || '00:00:00'}
            </span>
            <button
              onClick={onTogglePerformance}
              className="pointer-events-auto cursor-pointer text-[10px] px-2 py-0.5 rounded border border-[#FFB000]/50 hover:bg-[#FFB000]/20 text-[#FFB000] transition-colors"
            >
              {performanceMode ? 'PERF: ON (6K)' : 'PERF: HIGH (12K)'}
            </button>
          </div>
        </div>

        {/* Top segmented graphic bar matching reference */}
        <div className="w-full flex items-center gap-1.5 mt-1">
          <div className="h-[2px] bg-[#FFB000] w-24 shadow-[0_0_6px_#FFB000]" />
          <div className="h-[4px] bg-[#FF7A00] w-6" />
          <div className="h-[1px] bg-[#FFB000]/50 flex-grow" />
          <div className="h-[3px] bg-[#FFB000] w-12" />
          <div className="h-[1px] bg-[#FFB000]/30 w-32" />
        </div>
      </header>

      {/* ================= CORNER BRACKETS (Tactical Sci-Fi HUD) ================= */}
      {/* Top Left Bracket */}
      <div className="absolute top-4 left-4 w-7 h-7 border-t-2 border-l-2 border-[#FFB000]/80 pointer-events-none" />
      {/* Top Right Bracket */}
      <div className="absolute top-4 right-4 w-7 h-7 border-t-2 border-r-2 border-[#FFB000]/80 pointer-events-none" />
      {/* Bottom Left Bracket */}
      <div className="absolute bottom-4 left-4 w-7 h-7 border-b-2 border-l-2 border-[#FFB000]/80 pointer-events-none" />
      {/* Bottom Right Bracket */}
      <div className="absolute bottom-4 right-4 w-7 h-7 border-b-2 border-r-2 border-[#FFB000]/80 pointer-events-none" />

      {/* ================= RIGHT EDGE VERTICAL TICK LINES ================= */}
      <div className="absolute right-5 top-1/4 -translate-y-1/2 flex flex-col gap-2 pointer-events-none opacity-70">
        <div className="w-4 h-[1px] bg-[#FFB000]" />
        <div className="w-2 h-[1px] bg-[#FF7A00]" />
        <div className="w-2 h-[1px] bg-[#FF7A00]" />
        <div className="w-3 h-[1px] bg-[#FFB000]" />
        <div className="w-5 h-[1px] bg-[#FFB000] shadow-[0_0_4px_#FFB000]" />
        <div className="w-2 h-[1px] bg-[#FF7A00]" />
        <div className="w-3 h-[1px] bg-[#FFB000]" />
        <div className="w-2 h-[1px] bg-[#FF7A00]" />
        <div className="w-4 h-[1px] bg-[#FFB000]" />
      </div>

      {/* ================= LEFT SIDE TELEMETRY PANEL ================= */}
      <div className="absolute left-6 top-24 flex flex-col gap-3 text-[10px] tracking-wider pointer-events-auto bg-black/40 p-3 rounded border border-[#FFB000]/20 backdrop-blur-sm">
        <div className="text-[#FF7A00] font-semibold border-b border-[#FFB000]/30 pb-1 flex justify-between items-center">
          <span>DIAGNOSTICS</span>
          <span className="text-[9px] text-[#FFB000]/70">60 FPS</span>
        </div>

        {/* CPU */}
        <div className="flex flex-col gap-0.5">
          <div className="flex justify-between text-[#FFB000]">
            <span>CPU LOAD</span>
            <span>{Math.round(telemetry.cpu)}%</span>
          </div>
          <div className="w-28 h-1.5 bg-black border border-[#FFB000]/40 rounded-sm overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF7A00] to-[#FFB000] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, telemetry.cpu))}%` }}
            />
          </div>
        </div>

        {/* RAM */}
        <div className="flex flex-col gap-0.5">
          <div className="flex justify-between text-[#FFB000]">
            <span>RAM UTIL</span>
            <span>{Math.round(telemetry.ram)}%</span>
          </div>
          <div className="w-28 h-1.5 bg-black border border-[#FFB000]/40 rounded-sm overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF7A00] to-[#FFB000] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, telemetry.ram))}%` }}
            />
          </div>
        </div>

        {/* Battery */}
        <div className="flex flex-col gap-0.5">
          <div className="flex justify-between text-[#FFB000]">
            <span>BATTERY</span>
            <span>{Math.round(telemetry.battery)}%{telemetry.isCharging ? ' ⚡' : ''}</span>
          </div>
          <div className="w-28 h-1.5 bg-black border border-[#FFB000]/40 rounded-sm overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#FF7A00] to-[#FFB000] transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, telemetry.battery))}%` }}
            />
          </div>
        </div>

        {/* State readout & Manual Key Switcher */}
        <div className="mt-2 pt-2 border-t border-[#FFB000]/20 flex flex-col gap-1 text-[9px]">
          <span className="text-[#FF7A00]">STATE MODE:</span>
          <span className="text-[#FFB000] font-bold uppercase tracking-widest text-[11px] drop-shadow-[0_0_6px_#FFB000]">
            {state}
          </span>
          <div className="grid grid-cols-4 gap-1 mt-1">
            {(['idle', 'listening', 'thinking', 'speaking'] as OrbState[]).map((s, idx) => (
              <button
                key={s}
                onClick={() => onStateChange(s)}
                className={`py-0.5 px-1 rounded border text-[8px] transition-colors ${
                  state === s
                    ? 'bg-[#FFB000] text-black border-[#FFB000] font-bold'
                    : 'bg-black/60 text-[#FFB000]/70 border-[#FFB000]/30 hover:border-[#FFB000]'
                }`}
                title={`Press key ${idx + 1}`}
              >
                {idx + 1}:{s[0].toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {/* Latency Section Toggle */}
        <div className="mt-1 pt-1 border-t border-[#FFB000]/20">
          <button
            onClick={() => setShowLatency(!showLatency)}
            className="text-[9px] text-[#FFB000]/80 hover:text-[#FFB000] flex justify-between w-full"
          >
            <span>LATENCY METRICS</span>
            <span>{showLatency ? '▲' : '▼'}</span>
          </button>
          {showLatency && (
            <div className="flex flex-col gap-0.5 mt-1 text-[8px] text-[#FFB000]/90">
              <div className="flex justify-between">
                <span>STT:</span>
                <span>{latency?.sttMs ? `${latency.sttMs}ms` : '--'}</span>
              </div>
              <div className="flex justify-between">
                <span>LLM FIRST:</span>
                <span>{latency?.llmFirstTokenMs ? `${latency.llmFirstTokenMs}ms` : '--'}</span>
              </div>
              <div className="flex justify-between">
                <span>TTS AUDIO:</span>
                <span>{latency?.ttsFirstAudioMs ? `${latency.ttsFirstAudioMs}ms` : '--'}</span>
              </div>
              <div className="flex justify-between font-bold text-[#FFB000]">
                <span>TOTAL:</span>
                <span>{latency?.totalMs ? `${latency.totalMs}ms` : '--'}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ================= BOTTOM-RIGHT ROTATING DIAL (Matching Reference Image) ================= */}
      <div className="absolute right-6 bottom-6 flex items-center gap-3 pointer-events-none">
        <div className="flex flex-col text-right text-[9px] text-[#FFB000]/70 tracking-widest hidden sm:flex">
          <span>ORBITAL SYNC</span>
          <span className="text-[#FF7A00]">AZIMUTH 312.4°</span>
        </div>

        {/* Rotating Dial Reticle SVG */}
        <div className="relative w-14 h-14 flex items-center justify-center">
          {/* Outer ring with notches */}
          <svg className="w-14 h-14 animate-dial" viewBox="0 0 100 100">
            <circle
              cx="50"
              cy="50"
              r="46"
              fill="none"
              stroke="#FFB000"
              strokeWidth="1.5"
              strokeDasharray="4 6 12 4 8"
              opacity="0.8"
            />
            <circle
              cx="50"
              cy="50"
              r="38"
              fill="none"
              stroke="#FF7A00"
              strokeWidth="1"
              strokeDasharray="2 4"
              opacity="0.5"
            />
            {/* Cardinal ticks */}
            <line x1="50" y1="2" x2="50" y2="8" stroke="#FFB000" strokeWidth="2" />
            <line x1="50" y1="92" x2="50" y2="98" stroke="#FFB000" strokeWidth="2" />
            <line x1="2" y1="50" x2="8" y2="50" stroke="#FFB000" strokeWidth="2" />
            <line x1="92" y1="50" x2="98" y2="50" stroke="#FFB000" strokeWidth="2" />
          </svg>

          {/* Inner counter-rotating ring */}
          <svg className="w-9 h-9 absolute animate-dial-reverse" viewBox="0 0 60 60">
            <circle
              cx="30"
              cy="30"
              r="26"
              fill="none"
              stroke="#FFB000"
              strokeWidth="1"
              strokeDasharray="8 6"
              opacity="0.7"
            />
            <polygon
              points="30,8 33,14 27,14"
              fill="#FFB000"
            />
          </svg>

          {/* Glowing central amber dot */}
          <div className="w-2 h-2 rounded-full bg-[#FFB000] shadow-[0_0_8px_#FFB000]" />
        </div>
      </div>

      {/* ================= BOTTOM HUD FRAME BAR ================= */}
      <footer className="w-full flex flex-col gap-1">
        <div className="w-full flex items-center gap-1.5">
          <div className="h-[3px] bg-[#FFB000] w-36 shadow-[0_0_6px_#FFB000]" />
          <div className="h-[2px] bg-[#FF7A00] w-10" />
          <div className="h-[1px] bg-[#FFB000]/40 flex-grow" />
          <div className="h-[4px] bg-[#FFB000] w-20" />
          <div className="h-[1px] bg-[#FFB000]/30 w-48" />
        </div>

        <div className="flex justify-between items-center text-[10px] text-[#FFB000]/80 tracking-widest pt-1">
          <div className="flex items-center gap-4">
            <span>READY // CTRL+SPACE TO SUMMON</span>
            <span className="hidden md:inline text-[#FF7A00]">ESC TO DISMISS</span>
          </div>
          <div className="flex items-center gap-2 mr-20">
            <span className="text-[9px] opacity-70">LOCAL AI RUNTIME</span>
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#FFB000]" />
          </div>
        </div>
      </footer>
    </div>
  );
};
