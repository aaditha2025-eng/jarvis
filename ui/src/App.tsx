import React, { useState, useEffect, useCallback } from 'react';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import { Orb } from './components/Orb';
import { HudOverlay } from './components/HudOverlay';
import { ConversationLog } from './components/ConversationLog';
import { useJarvisSocket } from './hooks/useJarvisSocket';

export const App: React.FC = () => {
  const [performanceMode, setPerformanceMode] = useState<boolean>(false);
  const {
    state,
    amplitude,
    userText,
    assistantText,
    isStreaming,
    telemetry,
    latency,
    setManualState,
    sendMessage,
  } = useJarvisSocket();

  // Test amplitude generator when manually switched to speaking without backend
  const [localAmplitude, setLocalAmplitude] = useState<number>(0);

  useEffect(() => {
    let animId: number;
    if (state === 'speaking' && amplitude === 0) {
      // Simulate speech amplitude waveform when testing manually with key 4
      const startTime = performance.now();
      const updateAmp = () => {
        const t = (performance.now() - startTime) / 1000;
        const simulated =
          0.3 +
          Math.sin(t * 14) * 0.25 +
          Math.sin(t * 22) * 0.15 +
          (Math.random() - 0.5) * 0.2;
        setLocalAmplitude(Math.max(0.05, Math.min(1.0, simulated)));
        animId = requestAnimationFrame(updateAmp);
      };
      animId = requestAnimationFrame(updateAmp);
    } else {
      setLocalAmplitude(amplitude);
    }
    return () => cancelAnimationFrame(animId);
  }, [state, amplitude]);

  // Listen for Tauri events (global hotkey summon / dismiss)
  useEffect(() => {
    let unlistenSummon: (() => void) | undefined;
    let unlistenDismiss: (() => void) | undefined;

    if ((window as any).__TAURI_INTERNALS__) {
      import('@tauri-apps/api/event').then(({ listen }) => {
        listen('jarvis-summon', () => {
          setManualState('listening');
          sendMessage({ type: 'start_listening' });
        }).then((unlisten) => {
          unlistenSummon = unlisten;
        });

        listen('jarvis-dismiss', () => {
          setManualState('idle');
          sendMessage({ type: 'cancel' });
        }).then((unlisten) => {
          unlistenDismiss = unlisten;
        });
      });
    }

    return () => {
      if (unlistenSummon) unlistenSummon();
      if (unlistenDismiss) unlistenDismiss();
    };
  }, [setManualState, sendMessage]);

  // Keys 1-4 manual state switching for testing
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Ignore if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      switch (e.key) {
        case '1':
          setManualState('idle');
          break;
        case '2':
          setManualState('listening');
          break;
        case '3':
          setManualState('thinking');
          break;
        case '4':
          setManualState('speaking');
          break;
        case 'Escape':
          // Esc cancels any listening or speech instantly
          sendMessage({ type: 'cancel' });
          setManualState('idle');
          // If Tauri window is available, hide window
          if ((window as any).__TAURI_INTERNALS__) {
            import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
              getCurrentWindow().hide();
            });
          }
          break;
      }
    },
    [setManualState, sendMessage]
  );

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  return (
    <main className="relative w-screen h-screen bg-black overflow-hidden select-none">
      {/* CRT Scanline & vignette visual effects matching reference image */}
      <div className="scanlines pointer-events-none" />
      <div className="vignette pointer-events-none" />

      {/* 3D WebGL Canvas for the glowing amber orb */}
      <div className="absolute inset-0 z-10">
        <Canvas
          camera={{ position: [0, 0, 7.2], fov: 45 }}
          gl={{
            antialias: false,
            powerPreference: 'high-performance',
          }}
          dpr={performanceMode ? 1 : Math.min(window.devicePixelRatio, 1.5)}
        >
          <color attach="background" args={['#000000']} />
          <ambientLight intensity={0.4} />

          <Orb
            state={state}
            amplitude={localAmplitude}
            performanceMode={performanceMode}
          />

          {/* Additive light bloom effect (disabled in performance mode) */}
          {!performanceMode && (
            <EffectComposer multisampling={0}>
              <Bloom
                luminanceThreshold={0.12}
                luminanceSmoothing={0.85}
                intensity={1.4}
                radius={0.7}
              />
            </EffectComposer>
          )}
        </Canvas>
      </div>

      {/* Sci-Fi HUD Overlay */}
      <HudOverlay
        state={state}
        onStateChange={setManualState}
        telemetry={telemetry}
        latency={latency}
        performanceMode={performanceMode}
        onTogglePerformance={() => setPerformanceMode((p) => !p)}
      />

      {/* Conversation Log with typing animation */}
      <ConversationLog
        userText={userText}
        assistantText={assistantText}
        isStreaming={isStreaming}
      />
    </main>
  );
};

export default App;
