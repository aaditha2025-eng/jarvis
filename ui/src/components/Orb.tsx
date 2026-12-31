import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface OrbProps {
  state: OrbState;
  amplitude?: number; // 0.0 to 1.0
  performanceMode?: boolean;
}

export const Orb: React.FC<OrbProps> = ({ state, amplitude = 0, performanceMode = false }) => {
  const coreRef = useRef<THREE.Points>(null);
  const shellRef = useRef<THREE.Points>(null);
  const ring1Ref = useRef<THREE.Points>(null);
  const ring2Ref = useRef<THREE.Points>(null);
  const groupRef = useRef<THREE.Group>(null);

  const particleTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
      gradient.addColorStop(0.25, 'rgba(255, 215, 120, 0.9)');
      gradient.addColorStop(0.6, 'rgba(255, 130, 0, 0.35)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 64);
    }
    const texture = new THREE.CanvasTexture(canvas);
    return texture;
  }, []);

  const totalParticles = performanceMode ? 6000 : 12000;
  const coreCount = Math.floor(totalParticles * 0.22);
  const shellCount = Math.floor(totalParticles * 0.53);
  const ringCount = Math.floor(totalParticles * 0.125);

  // 1. Core Particles (Dense, bright golden core)
  const [corePositions, coreColors] = useMemo(() => {
    const pos = new Float32Array(coreCount * 3);
    const col = new Float32Array(coreCount * 3);
    for (let i = 0; i < coreCount; i++) {
      const r = Math.pow(Math.random(), 2.2) * 0.75 + 0.05;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      pos[i * 3 + 2] = r * Math.cos(phi);

      // Core colors: White-yellow to intense amber
      const mix = Math.random();
      col[i * 3] = 1.0;                       // R
      col[i * 3 + 1] = 0.75 + mix * 0.25;    // G: bright golden
      col[i * 3 + 2] = 0.2 + mix * 0.4;      // B: brilliant warmth
    }
    return [pos, col];
  }, [coreCount]);

  // 2. Shell Particles (Fibonacci sphere distribution with filaments)
  const [shellPositions, shellOriginals, shellColors] = useMemo(() => {
    const pos = new Float32Array(shellCount * 3);
    const orig = new Float32Array(shellCount * 3);
    const col = new Float32Array(shellCount * 3);

    for (let i = 0; i < shellCount; i++) {
      // Golden spiral distribution
      const y = 1 - (i / (shellCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = i * 2.3999632; // Golden angle

      const baseR = 1.6 + Math.sin(i * 0.3) * 0.25 + (Math.random() - 0.5) * 0.35;
      const x = Math.cos(theta) * radiusAtY * baseR;
      const py = y * baseR;
      const z = Math.sin(theta) * radiusAtY * baseR;

      pos[i * 3] = x;
      pos[i * 3 + 1] = py;
      pos[i * 3 + 2] = z;

      orig[i * 3] = x;
      orig[i * 3 + 1] = py;
      orig[i * 3 + 2] = z;

      // Color: Deep amber to vibrant orange
      const dist = Math.sqrt(x * x + py * py + z * z);
      const factor = Math.min(1, Math.max(0, (dist - 1.2) / 1.0));
      col[i * 3] = 1.0;
      col[i * 3 + 1] = 0.65 - factor * 0.25; // G: 0.65 down to 0.4
      col[i * 3 + 2] = 0.05 + Math.random() * 0.1;
    }
    return [pos, orig, col];
  }, [shellCount]);

  // 3. Ring 1 Particles (Fragmented orbital ring)
  const [ring1Positions, ring1Colors] = useMemo(() => {
    const pos = new Float32Array(ringCount * 3);
    const col = new Float32Array(ringCount * 3);
    for (let i = 0; i < ringCount; i++) {
      // Clustered in arcs with gaps
      const angle = (i / ringCount) * Math.PI * 2 + (Math.floor(i / 100) * 0.3);
      const radius = 2.4 + (Math.random() - 0.5) * 0.25;
      const z = (Math.random() - 0.5) * 0.18;

      pos[i * 3] = Math.cos(angle) * radius;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 0.15;
      pos[i * 3 + 2] = Math.sin(angle) * radius + z;

      col[i * 3] = 1.0;
      col[i * 3 + 1] = 0.55 + Math.random() * 0.2;
      col[i * 3 + 2] = 0.05;
    }
    return [pos, col];
  }, [ringCount]);

  // 4. Ring 2 Particles (Tilted counter-rotating ring)
  const [ring2Positions, ring2Colors] = useMemo(() => {
    const pos = new Float32Array(ringCount * 3);
    const col = new Float32Array(ringCount * 3);
    for (let i = 0; i < ringCount; i++) {
      const angle = (i / ringCount) * Math.PI * 2;
      const radius = 2.75 + (Math.random() - 0.5) * 0.3;
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.4;
      const z = Math.sin(angle) * radius * 0.9;

      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;

      col[i * 3] = 1.0;
      col[i * 3 + 1] = 0.48 + Math.random() * 0.25;
      col[i * 3 + 2] = 0.02;
    }
    return [pos, col];
  }, [ringCount]);

  // Animation frame loop
  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    if (!groupRef.current || !shellRef.current || !coreRef.current || !ring1Ref.current || !ring2Ref.current) {
      return;
    }

    // Target scales and rotation speeds based on State
    let targetScale = 1.0;
    let baseRotSpeed = 0.25;
    let ringSpeedMultiplier = 1.0;

    switch (state) {
      case 'idle':
        targetScale = 1.0 + Math.sin(t * 1.5) * 0.025;
        baseRotSpeed = 0.2;
        ringSpeedMultiplier = 1.0;
        break;

      case 'listening':
        // Contract particles slightly, core brightens
        targetScale = 0.86 + Math.sin(t * 4.0) * 0.03;
        baseRotSpeed = 0.35;
        ringSpeedMultiplier = 1.4;
        break;

      case 'thinking':
        // Faster rotation, outer rings spin in opposite directions
        targetScale = 1.05 + Math.sin(t * 6.0) * 0.04;
        baseRotSpeed = 1.8;
        ringSpeedMultiplier = 3.5;
        break;

      case 'speaking':
        // Radial pulse waves driven by live audio amplitude
        const clampedAmp = Math.min(1.0, Math.max(0.0, amplitude));
        targetScale = 1.0 + clampedAmp * 0.38 + Math.sin(t * 12.0) * (clampedAmp * 0.08);
        baseRotSpeed = 0.5 + clampedAmp * 0.8;
        ringSpeedMultiplier = 1.8 + clampedAmp * 2.0;
        break;
    }

    // Smoothly interpolate group scale
    groupRef.current.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);

    // Group gentle yaw/pitch drift
    groupRef.current.rotation.y += delta * baseRotSpeed;
    groupRef.current.rotation.x = Math.sin(t * 0.4) * 0.1;

    // Ring 1 and Ring 2 counter-rotation
    if (state === 'thinking') {
      ring1Ref.current.rotation.y += delta * 2.2 * ringSpeedMultiplier;
      ring2Ref.current.rotation.y -= delta * 2.0 * ringSpeedMultiplier;
      ring2Ref.current.rotation.x += delta * 0.5;
    } else {
      ring1Ref.current.rotation.y += delta * 0.3 * ringSpeedMultiplier;
      ring2Ref.current.rotation.y -= delta * 0.25 * ringSpeedMultiplier;
    }

    // Core pulsing animation
    if (coreRef.current) {
      const coreScale = (state === 'listening' ? 1.3 : 1.0) + (state === 'speaking' ? amplitude * 0.4 : 0);
      coreRef.current.scale.set(coreScale, coreScale, coreScale);
    }

    // Dynamic wave pulse on shell positions during 'speaking'
    if (state === 'speaking' && shellRef.current) {
      const positions = shellRef.current.geometry.attributes.position.array as Float32Array;
      const pulsePhase = t * 8.0;
      for (let i = 0; i < shellCount; i++) {
        const ox = shellOriginals[i * 3];
        const oy = shellOriginals[i * 3 + 1];
        const oz = shellOriginals[i * 3 + 2];
        const dist = Math.sqrt(ox * ox + oy * oy + oz * oz);

        // Spherical wave propagation
        const wave = Math.sin(dist * 4.0 - pulsePhase) * amplitude * 0.14;
        positions[i * 3] = ox * (1 + wave);
        positions[i * 3 + 1] = oy * (1 + wave);
        positions[i * 3 + 2] = oz * (1 + wave);
      }
      shellRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  return (
    <group ref={groupRef}>
      {/* 1. Bright Golden Core */}
      <points ref={coreRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[corePositions, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[coreColors, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          map={particleTexture}
          size={performanceMode ? 0.075 : 0.085}
          vertexColors
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          opacity={state === 'listening' ? 1.0 : 0.85}
        />
      </points>

      {/* 2. Main Spherical Particle Shell */}
      <points ref={shellRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[shellPositions, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[shellColors, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          map={particleTexture}
          size={performanceMode ? 0.055 : 0.065}
          vertexColors
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          opacity={0.8}
        />
      </points>

      {/* 3. Fragmented Outer Ring 1 */}
      <points ref={ring1Ref}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[ring1Positions, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[ring1Colors, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          map={particleTexture}
          size={performanceMode ? 0.06 : 0.07}
          vertexColors
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          opacity={0.7}
        />
      </points>

      {/* 4. Tilted Outer Ring 2 */}
      <points ref={ring2Ref} rotation={[0.45, 0.2, 0.35]}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[ring2Positions, 3]}
          />
          <bufferAttribute
            attach="attributes-color"
            args={[ring2Colors, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          map={particleTexture}
          size={performanceMode ? 0.05 : 0.06}
          vertexColors
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          opacity={0.65}
        />
      </points>
    </group>
  );
};
