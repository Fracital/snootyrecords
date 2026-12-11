"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import type { RadioDriveState } from "./RadioHighway";

/**
 * Procedural burled mahogany wood texture for the iconic 2003 NB2 Miata Nardi Torino trim
 * (Nardi 3-spoke wooden steering wheel rim & teardrop Nardi wood shift knob).
 */
function createNardiWoodTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#5c2712";
  g.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 2) {
    const wave = Math.sin(y * 0.12) * 18 + Math.cos(y * 0.045) * 10;
    const tone = Math.floor(28 + Math.abs(wave));
    g.fillStyle = `rgba(${78 + tone}, ${28 + Math.floor(tone * 0.45)}, ${12 + Math.floor(tone * 0.2)}, 0.55)`;
    g.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 40; i++) {
    const x = (i * 53) % 256;
    const y = (i * 89) % 256;
    const grad = g.createRadialGradient(x, y, 1, x, y, 16);
    grad.addColorStop(0, "rgba(32, 10, 4, 0.55)");
    grad.addColorStop(1, "rgba(32, 10, 4, 0)");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, 16, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 2003 NB2 Miata white-rimmed / red-amber backlit twin circular gauge cluster texture.
 */
function createNB2GaugeTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0a0707";
  g.fillRect(0, 0, 512, 256);

  const drawDial = (cx: number, cy: number, r: number, label: string, needleAngle: number) => {
    // Silver chrome bezel ring
    g.strokeStyle = "#9e9894";
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();

    // Warm dark-amber NB2 backlit face
    const face = g.createRadialGradient(cx, cy, 4, cx, cy, r);
    face.addColorStop(0, "#241110");
    face.addColorStop(0.75, "#150a0a");
    face.addColorStop(1, "#0b0506");
    g.fillStyle = face;
    g.beginPath();
    g.arc(cx, cy, r - 3, 0, Math.PI * 2);
    g.fill();

    // Tick marks (amber-red NB2 glow, redline on tach)
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * 0.78 + (i / 14) * Math.PI * 1.44;
      const isRedline = label === "RPM" && i >= 11;
      g.strokeStyle = isRedline ? "#ff262a" : "#ff6b42";
      g.lineWidth = i % 2 === 0 ? 3 : 1.5;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (r - 18), cy + Math.sin(a) * (r - 18));
      g.lineTo(cx + Math.cos(a) * (r - 7), cy + Math.sin(a) * (r - 7));
      g.stroke();
    }

    g.fillStyle = "#ff855c";
    g.font = "bold 14px monospace";
    g.textAlign = "center";
    g.fillText(label, cx, cy + r * 0.52);

    // Glowing red NB2 needle
    g.strokeStyle = "#ff3228";
    g.lineWidth = 4;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(needleAngle) * (r - 16), cy + Math.sin(needleAngle) * (r - 16));
    g.stroke();

    g.fillStyle = "#2b2422";
    g.beginPath();
    g.arc(cx, cy, 9, 0, Math.PI * 2);
    g.fill();
  };

  // Left: Tachometer (~3200 RPM), Right: Speedometer (~55 MPH), Center small oil/fuel
  drawDial(135, 134, 86, "RPM", -Math.PI * 0.68);
  drawDial(377, 134, 86, "MPH", -Math.PI * 0.36);
  drawDial(256, 178, 36, "OIL", -Math.PI * 0.5);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Reusable 2003 NB2 Miata chrome-ringed circular eyeball air vent.
 */
function EyeballVent({ position, rotation = [0, 0, 0] }: { position: [number, number, number]; rotation?: [number, number, number] }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Brushed chrome outer bezel */}
      <mesh>
        <torusGeometry args={[0.044, 0.0065, 10, 24]} />
        <meshStandardMaterial color="#c9c4be" metalness={0.85} roughness={0.22} />
      </mesh>
      {/* Recessed dark eyeball louvre core */}
      <mesh position={[0, 0, -0.008]}>
        <cylinderGeometry args={[0.04, 0.04, 0.02, 18]} />
        <meshStandardMaterial color="#110e0e" roughness={0.85} />
      </mesh>
      {/* Horizontal directional fins */}
      {[-0.014, 0, 0.014].map((vy, i) => (
        <mesh key={i} position={[0, vy, 0.002]}>
          <boxGeometry args={[0.068, 0.004, 0.006]} />
          <meshStandardMaterial color="#252020" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 2003 Mazda MX-5 Miata (NB2) — Nardi Torino Trim Interior (First-Person Passenger Seat POV).
 * Features:
 * - Authentic 3-spoke brushed-aluminum & mahogany Nardi Torino steering wheel gently tracking road curves
 * - Hooded NB2 twin circular red-amber backlit instrument cluster
 * - 4 signature NB2 chrome-ringed eyeball air vents
 * - Rounded center tombstone with live audio-reactive FFT car stereo LCD (clickable Play/Pause!) + backlit HVAC dials
 * - Signature Nardi mahogany wood shift knob & leather boot on the center tunnel
 * - Slim roadster windshield frame, A-pillars, hanging rearview mirror, and twin headlights illuminating the wet road
 */
export function MiataNardiInterior({
  driveStateRef,
}: {
  driveStateRef: React.MutableRefObject<RadioDriveState>;
}) {
  const {
    activeTrack,
    activeRelease,
    radioStation,
    isPlaying,
    togglePlay,
    fftBinsRef,
    reducedMotion,
  } = useSnooty();

  const cabinRef = useRef<THREE.Group>(null);
  const wheelRef = useRef<THREE.Group>(null);
  const lastLcdDrawRef = useRef(-1);

  const { woodTex, gaugeTex, dashLeatherMat, chromeMat, darkTrimMat } = useMemo(() => {
    const wTex = createNardiWoodTexture();
    const gTex = createNB2GaugeTexture();
    const dMat = new THREE.MeshStandardMaterial({
      color: "#1b1718",
      roughness: 0.82,
      metalness: 0.06,
    });
    const cMat = new THREE.MeshStandardMaterial({
      color: "#d4cec8",
      metalness: 0.88,
      roughness: 0.22,
    });
    const tMat = new THREE.MeshStandardMaterial({
      color: "#120f10",
      roughness: 0.88,
      metalness: 0.05,
    });
    return { woodTex: wTex, gaugeTex: gTex, dashLeatherMat: dMat, chromeMat: cMat, darkTrimMat: tMat };
  }, []);

  // Live retro DIN stereo LCD Canvas & Texture returned directly from useMemo (100% React 19 StrictMode safe)
  const { stereoCanvas, stereoTexture } = useMemo(() => {
    if (typeof document === "undefined") {
      return { stereoCanvas: null, stereoTexture: null };
    }
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 224;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return { stereoCanvas: c, stereoTexture: tex };
  }, []);

  const headTargetL = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(-1.1, -0.35, -34);
    return o;
  }, []);
  const headTargetR = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(1.1, -0.35, -34);
    return o;
  }, []);

  useFrame((state) => {
    const drive = driveStateRef.current;

    // Gentle suspension bob & subtle curve body roll
    if (cabinRef.current) {
      cabinRef.current.position.y = drive.bobY;
      cabinRef.current.rotation.z = drive.roadRoll;
    }

    // Smoothly turn the 3-spoke Nardi Torino wheel into every procedural bend
    if (wheelRef.current) {
      wheelRef.current.rotation.z = drive.steerAngle * 1.45;
    }

    // Redraw retro NB2 crimson-amber LCD stereo display at ~20Hz
    const now = state.clock.elapsedTime;
    if (stereoCanvas && stereoTexture && now - lastLcdDrawRef.current > 0.05) {
      lastLcdDrawRef.current = now;
      const g = stereoCanvas.getContext("2d");
      if (g) {
        // Deep retro dark-crimson VFD display glass
        g.fillStyle = "#120708";
        g.fillRect(0, 0, 512, 224);

        // Subtle scanlines
        g.fillStyle = "rgba(255, 65, 55, 0.04)";
        for (let y = 0; y < 224; y += 4) g.fillRect(0, y, 512, 1);

        // Outer LCD frame
        g.strokeStyle = "rgba(255, 76, 68, 0.38)";
        g.lineWidth = 3;
        g.strokeRect(8, 8, 496, 208);

        // Top frequency & stereo status strip
        g.fillStyle = "#ff4e46";
        g.font = "bold 20px monospace";
        g.textAlign = "left";
        g.fillText(`${radioStation.freq}  //  SNOOTY RADIO`, 24, 42);

        g.textAlign = "right";
        g.fillStyle = isPlaying ? "#ff8878" : "#99423e";
        g.fillText(isPlaying ? "● STEREO" : "❚❚ PAUSED", 488, 42);

        // Track title & artist
        g.textAlign = "left";
        g.fillStyle = "#ffe5dc";
        g.font = "bold 28px Georgia, serif";
        g.fillText(activeTrack.title.slice(0, 26), 24, 92);

        g.fillStyle = "#df8a7e";
        g.font = "17px monospace";
        g.fillText(`${activeRelease.artist}  ·  ${radioStation.name}`.slice(0, 38), 24, 122);

        // 16 live Web Audio FFT equalizer bars
        const bins = fftBinsRef.current;
        const barW = 24;
        const gap = 5;
        const startX = 24;
        const baseY = 198;
        const maxH = 56;
        for (let b = 0; b < 16; b++) {
          const val = isPlaying
            ? Math.max(0.08, bins[b] ?? 0.08)
            : 0.06 + Math.sin(now * 2 + b * 0.5) * 0.02;
          const h = Math.round(val * maxH);
          const x = startX + b * (barW + gap);
          const grad = g.createLinearGradient(x, baseY, x, baseY - maxH);
          grad.addColorStop(0, "#d62228");
          grad.addColorStop(0.65, "#ff5844");
          grad.addColorStop(1, "#ffbe96");
          g.fillStyle = grad;
          g.fillRect(x, baseY - h, barW, h);
        }

        stereoTexture.needsUpdate = true;
      }
    }
  });

  return (
    <group ref={cabinRef}>
      <primitive object={headTargetL} />
      <primitive object={headTargetR} />

      {/* ==================== TWIN MIATA HEADLIGHTS (ILLUMINATING WET HIGHWAY AHEAD) ==================== */}
      {!reducedMotion && (
        <>
          <spotLight
            position={[-0.64, 0.56, -1.5]}
            target={headTargetL}
            color="#ffe8d2"
            intensity={82}
            distance={85}
            angle={0.56}
            penumbra={0.85}
            decay={1.45}
          />
          <spotLight
            position={[0.64, 0.56, -1.5]}
            target={headTargetR}
            color="#ffe8d2"
            intensity={82}
            distance={85}
            angle={0.56}
            penumbra={0.85}
            decay={1.45}
          />
        </>
      )}

      {/* Warm Mazda red-amber cabin fill so Nardi mahogany wood, brushed aluminum spokes & chrome vents gleam */}
      <pointLight position={[0.04, 0.98, 0.24]} color="#ff725e" intensity={2.4} distance={3.2} decay={2} />
      <pointLight position={[-0.28, 1.02, 0.32]} color="#f0c4b0" intensity={1.15} distance={2.8} decay={2} />

      {/* ==================== EXTERIOR HOOD BULGE VISIBLE THROUGH WINDSHIELD ==================== */}
      <mesh position={[0, 0.62, -1.22]} rotation={[0.07, 0, 0]}>
        <boxGeometry args={[1.48, 0.08, 1.35]} />
        <meshPhysicalMaterial
          color="#240b0e"
          roughness={0.28}
          metalness={0.45}
          clearcoat={0.85}
          clearcoatRoughness={0.18}
        />
      </mesh>
      {/* Classic NB2 Miata subtle center hood contour */}
      <mesh position={[0, 0.665, -1.16]} rotation={[0.07, 0, 0]}>
        <boxGeometry args={[0.62, 0.03, 1.18]} />
        <meshPhysicalMaterial
          color="#2c0d11"
          roughness={0.26}
          metalness={0.45}
          clearcoat={0.85}
          clearcoatRoughness={0.18}
        />
      </mesh>

      {/* ==================== ROADSTER WINDSHIELD FRAME, SLIM A-PILLARS & REARVIEW MIRROR ==================== */}
      {/* Top convertible header rail */}
      <mesh position={[0, 1.34, -0.22]} rotation={[0.25, 0, 0]} material={darkTrimMat}>
        <boxGeometry args={[1.54, 0.085, 0.14]} />
      </mesh>
      {/* Left driver A-pillar */}
      <mesh position={[-0.73, 1.04, -0.34]} rotation={[-0.48, 0, -0.09]} material={darkTrimMat}>
        <boxGeometry args={[0.068, 0.72, 0.085]} />
      </mesh>
      {/* Right passenger A-pillar */}
      <mesh position={[0.73, 1.04, -0.34]} rotation={[-0.48, 0, 0.09]} material={darkTrimMat}>
        <boxGeometry args={[0.068, 0.72, 0.085]} />
      </mesh>
      {/* Compact hanging rearview mirror */}
      <group position={[0.0, 1.24, -0.26]} rotation={[0.06, -0.14, 0]}>
        <mesh position={[0, 0.055, -0.01]} material={darkTrimMat}>
          <cylinderGeometry args={[0.008, 0.008, 0.09, 8]} />
        </mesh>
        <mesh material={darkTrimMat}>
          <boxGeometry args={[0.21, 0.062, 0.024]} />
        </mesh>
        {/* Subtle crimson moonlit mirror glass */}
        <mesh position={[0, 0, 0.013]}>
          <planeGeometry args={[0.194, 0.048]} />
          <meshStandardMaterial color="#2a0c0e" emissive="#420e12" emissiveIntensity={0.65} roughness={0.1} metalness={0.9} />
        </mesh>
      </group>

      {/* ==================== 2003 NB2 MIATA ROUNDED DASHBOARD & SEALED CABIN FIREWALL ==================== */}
      {/* Main upper padded dash cowl */}
      <mesh position={[0, 0.76, -0.44]} material={dashLeatherMat}>
        <boxGeometry args={[1.52, 0.14, 0.42]} />
      </mesh>
      {/* Full-width sealed cabin firewall & floor pan (prevents road lines showing through footwell) */}
      <mesh position={[0, 0.36, -0.46]} material={darkTrimMat}>
        <boxGeometry args={[1.56, 0.76, 0.1]} />
      </mesh>
      <mesh position={[0, 0.12, 0.08]} material={darkTrimMat}>
        <boxGeometry args={[1.56, 0.08, 1.2]} />
      </mesh>
      {/* Lower driver knee bolster & steering column surround */}
      <mesh position={[-0.42, 0.56, -0.34]} material={darkTrimMat}>
        <boxGeometry args={[0.64, 0.28, 0.26]} />
      </mesh>
      {/* Lower passenger glovebox & knee bolster */}
      <mesh position={[0.38, 0.56, -0.34]} material={darkTrimMat}>
        <boxGeometry args={[0.62, 0.28, 0.26]} />
      </mesh>
      {/* Subtle passenger airbag & glovebox seam accent */}
      <mesh position={[0.42, 0.75, -0.228]}>
        <boxGeometry args={[0.36, 0.08, 0.004]} />
        <meshStandardMaterial color="#130f10" roughness={0.9} />
      </mesh>
      {/* Left driver & right passenger door card top rails */}
      <mesh position={[-0.74, 0.62, 0.18]} material={dashLeatherMat}>
        <boxGeometry args={[0.1, 0.52, 1.25]} />
      </mesh>
      <mesh position={[0.74, 0.62, 0.18]} material={dashLeatherMat}>
        <boxGeometry args={[0.1, 0.52, 1.25]} />
      </mesh>

      {/* 4 Signature NB2 Chrome-Ringed Circular Eyeball Air Vents */}
      <EyeballVent position={[-0.17, 0.74, -0.225]} />
      <EyeballVent position={[0.17, 0.74, -0.225]} />
      <EyeballVent position={[0.63, 0.74, -0.24]} rotation={[0, -0.22, 0]} />
      <EyeballVent position={[-0.64, 0.74, -0.24]} rotation={[0, 0.22, 0]} />

      {/* ==================== CENTER TOMBSTONE CONSOLE & LIVE RETRO FM STEREO ==================== */}
      <group position={[0, 0.64, -0.22]} rotation={[-0.14, 0, 0]}>
        {/* Rounded NB2 Tombstone Bezel */}
        <mesh material={darkTrimMat}>
          <boxGeometry args={[0.26, 0.42, 0.1]} />
        </mesh>
        {/* Brushed silver Nardi trim outline around stereo bay */}
        <mesh position={[0, 0.06, 0.049]} material={chromeMat}>
          <boxGeometry args={[0.215, 0.118, 0.006]} />
        </mesh>

        {/* Live Glowing Audio-Reactive FM Car Stereo Display (Click to Play / Pause!) */}
        {stereoTexture && (
          <mesh
            position={[0, 0.06, 0.055]}
            onClick={(e) => {
              e.stopPropagation();
              togglePlay();
            }}
            onPointerOver={() => {
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              document.body.style.cursor = "auto";
            }}
          >
            <planeGeometry args={[0.198, 0.092]} />
            <meshBasicMaterial map={stereoTexture} toneMapped={false} />
          </mesh>
        )}

        {/* 3 Classic NB2 Backlit Rotary HVAC Climate Dials beneath the stereo */}
        {[-0.068, 0, 0.068].map((dx, i) => (
          <group key={i} position={[dx, -0.065, 0.052]}>
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.021, 0.023, 0.018, 18]} />
              <meshStandardMaterial color="#181314" roughness={0.5} metalness={0.3} />
            </mesh>
            {/* Glowing red-amber Mazda ring */}
            <mesh position={[0, 0, -0.002]}>
              <torusGeometry args={[0.023, 0.0025, 8, 20]} />
              <meshBasicMaterial color={[2.2, 0.35, 0.25]} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>

      {/* ==================== CENTER TUNNEL & SIGNATURE NARDI MAHOGANY SHIFT KNOB ==================== */}
      <group position={[0, 0.34, 0.04]}>
        {/* Sporty low Miata center tunnel */}
        <mesh material={darkTrimMat}>
          <boxGeometry args={[0.24, 0.22, 0.78]} />
        </mesh>
        {/* Leather shift boot + brushed silver collar */}
        <mesh position={[0, 0.14, -0.08]} material={dashLeatherMat}>
          <coneGeometry args={[0.062, 0.085, 12]} />
        </mesh>
        <mesh position={[0, 0.112, -0.08]} rotation={[Math.PI / 2, 0, 0]} material={chromeMat}>
          <torusGeometry args={[0.06, 0.005, 8, 20]} />
        </mesh>
        {/* Iconic Nardi Torino Polished Teardrop Mahogany Wood Shift Knob */}
        <group position={[0, 0.215, -0.08]} rotation={[0.08, 0, -0.04]}>
          <mesh>
            <sphereGeometry args={[0.028, 18, 18]} />
            <meshPhysicalMaterial
              map={woodTex ?? undefined}
              color="#c87a4e"
              roughness={0.18}
              metalness={0.08}
              clearcoat={1.0}
              clearcoatRoughness={0.08}
            />
          </mesh>
          <mesh position={[0, -0.025, 0]} material={chromeMat}>
            <cylinderGeometry args={[0.014, 0.01, 0.024, 14]} />
          </mesh>
        </group>
      </group>

      {/* ==================== DRIVER'S SIDE: HOODED NB2 GAUGE CLUSTER & NARDI TORINO WHEEL ==================== */}
      <group position={[-0.39, 0.82, -0.34]}>
        {/* Classic rounded NB2 instrument binnacle hood */}
        <mesh rotation={[0, 0, Math.PI / 2]} material={dashLeatherMat}>
          <cylinderGeometry args={[0.13, 0.13, 0.34, 18, 1, false, 0, Math.PI]} />
        </mesh>
        {/* Glowing Twin Circular NB2 Instrument Dials (RPM + MPH) clearly visible through Nardi wheel */}
        {gaugeTex && (
          <mesh position={[0, -0.005, 0.132]} rotation={[-0.08, 0.08, 0]}>
            <planeGeometry args={[0.31, 0.145]} />
            <meshBasicMaterial map={gaugeTex} toneMapped={false} />
          </mesh>
        )}
      </group>

      {/* Iconic 2003 Nardi Torino 3-Spoke Steering Wheel (mahogany wood rim + brushed aluminum spokes!) */}
      <group position={[-0.39, 0.80, -0.06]} rotation={[-0.22, 0.06, 0]}>
        {/* Steering column stalk */}
        <mesh position={[0, 0, -0.14]} rotation={[Math.PI / 2, 0, 0]} material={darkTrimMat}>
          <cylinderGeometry args={[0.042, 0.052, 0.24, 14]} />
        </mesh>

        {/* Rotating wheel assembly synced to procedural highway curves */}
        <group ref={wheelRef}>
          {/* Rich Polished Mahogany Wood Rim (Nardi Torino signature!) */}
          <mesh>
            <torusGeometry args={[0.175, 0.017, 14, 42]} />
            <meshPhysicalMaterial
              map={woodTex ?? undefined}
              color="#cf8154"
              roughness={0.2}
              metalness={0.06}
              clearcoat={1.0}
              clearcoatRoughness={0.08}
            />
          </mesh>

          {/* 3 Brushed Aluminum Nardi Spokes (left, right, bottom) */}
          <mesh position={[-0.082, 0.012, -0.005]} rotation={[0, 0, 0.14]} material={chromeMat}>
            <boxGeometry args={[0.155, 0.026, 0.008]} />
          </mesh>
          <mesh position={[0.082, 0.012, -0.005]} rotation={[0, 0, -0.14]} material={chromeMat}>
            <boxGeometry args={[0.155, 0.026, 0.008]} />
          </mesh>
          <mesh position={[0, -0.085, -0.005]} material={chromeMat}>
            <boxGeometry args={[0.032, 0.155, 0.008]} />
          </mesh>

          {/* Center Nardi Torino Horn Pad + Brushed Emblem Ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]} material={dashLeatherMat}>
            <cylinderGeometry args={[0.058, 0.064, 0.032, 22]} />
          </mesh>
          <mesh position={[0, 0, 0.017]} material={chromeMat}>
            <torusGeometry args={[0.024, 0.0035, 8, 20]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
