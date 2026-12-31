import { useState, useEffect, useRef, useCallback } from 'react';
import type { OrbState } from '../components/Orb';

export interface TelemetryData {
  cpu: number;
  ram: number;
  battery: number;
  isCharging?: boolean;
}

export interface LatencyData {
  sttMs?: number;
  llmFirstTokenMs?: number;
  ttsFirstAudioMs?: number;
  totalMs?: number;
}

export interface JarvisSocketState {
  state: OrbState;
  amplitude: number;
  userText: string;
  assistantText: string;
  isStreaming: boolean;
  telemetry: TelemetryData;
  latency: LatencyData;
  isConnected: boolean;
}

export function useJarvisSocket(serverUrl: string = 'ws://127.0.0.1:8765/ws') {
  const [socketState, setSocketState] = useState<JarvisSocketState>({
    state: 'idle',
    amplitude: 0,
    userText: '',
    assistantText: '',
    isStreaming: false,
    telemetry: { cpu: 12, ram: 42, battery: 94, isCharging: true },
    latency: {},
    isConnected: false,
  });

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(serverUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setSocketState((prev) => ({ ...prev, isConnected: true }));
        console.log('[JARVIS WS] Connected to backend');
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          // Handle message types
          switch (data.type) {
            case 'state':
              setSocketState((prev) => ({ ...prev, state: data.state }));
              break;

            case 'amplitude':
              setSocketState((prev) => ({ ...prev, amplitude: data.value ?? 0 }));
              break;

            case 'transcript_user':
              setSocketState((prev) => ({ ...prev, userText: data.text }));
              break;

            case 'transcript_stream':
              setSocketState((prev) => ({
                ...prev,
                assistantText: (prev.assistantText || '') + data.token,
                isStreaming: true,
              }));
              break;

            case 'transcript_complete':
              setSocketState((prev) => ({
                ...prev,
                assistantText: data.text ?? prev.assistantText,
                isStreaming: false,
              }));
              break;

            case 'telemetry':
              setSocketState((prev) => ({
                ...prev,
                telemetry: {
                  cpu: data.cpu ?? prev.telemetry.cpu,
                  ram: data.ram ?? prev.telemetry.ram,
                  battery: data.battery ?? prev.telemetry.battery,
                  isCharging: data.is_charging ?? prev.telemetry.isCharging,
                },
              }));
              break;

            case 'latency':
              setSocketState((prev) => ({
                ...prev,
                latency: {
                  sttMs: data.stt_ms,
                  llmFirstTokenMs: data.llm_first_token_ms,
                  ttsFirstAudioMs: data.tts_first_audio_ms,
                  totalMs: data.total_ms,
                },
              }));
              break;

            case 'reset':
              setSocketState((prev) => ({
                ...prev,
                userText: '',
                assistantText: '',
                isStreaming: false,
                amplitude: 0,
              }));
              break;
          }
        } catch (err) {
          console.error('[JARVIS WS] Parse error:', err);
        }
      };

      ws.onclose = () => {
        setSocketState((prev) => ({ ...prev, isConnected: false }));
        reconnectTimeoutRef.current = setTimeout(connect, 2000);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch (err) {
      console.warn('[JARVIS WS] Connection failed, retrying in 2s...', err);
      reconnectTimeoutRef.current = setTimeout(connect, 2000);
    }
  }, [serverUrl]);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [connect]);

  const sendMessage = useCallback((msg: object) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  const setManualState = useCallback(
    (newState: OrbState) => {
      setSocketState((prev) => ({ ...prev, state: newState }));
      sendMessage({ type: 'set_state', state: newState });
    },
    [sendMessage]
  );

  return {
    ...socketState,
    setManualState,
    sendMessage,
    setSocketState,
  };
}
