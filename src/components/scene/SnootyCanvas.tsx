"use client";

import React, { useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import { SceneZone } from "@/data/catalog";
import { MoonBeam } from "./MoonBeam";
import { WetHighway } from "./WetHighway";
import { NocturnalFlora } from "./NocturnalFlora";
import { ContemplateWebs } from "./ContemplateWebs";
import { PassingCar } from "./PassingCar";
import { InteractiveEP, MerchShowcase3D } from "./InteractiveEP";
import { SnootyRadioScene } from "./radio/SnootyRadioScene";
import { createSnootyRenderer } from "./engine/graphicsEngine";
import { NocturnalSkyDome } from "./engine/NocturnalSkyDome";
import { GraphicsPipeline } from "./engine/GraphicsPipeline";

const CAMERA_PRESETS: Record<
  SceneZone,
  { pos: [number, number, number]; lookAt: [number, number, number] }
> = {
  home: { pos: [0, 2.35, 10.6], lookAt: [0, 3.15, -3.5] },
  artist: { pos: [-4.6, 3.1, 6.2], lookAt: [-1.2, 2.8, -5.5] },
  merch: { pos: [18, 3.05, 3.6], lookAt: [18, 2.05, -6] },
  news: { pos: [0.8, 5.2, 8.8], lookAt: [0, 7.6, -12] },
  mgmt: { pos: [-4.2, 2.6, 4.4], lookAt: [-6.8, 4.8, -10] },
  // 2003 NB2 Miata Nardi Torino passenger-seat POV: pulled back to frame the Nardi mahogany wheel,
  // glowing NB2 gauges, chrome eyeball vents, live-FFT stereo tombstone, AND wide windshield road view!
  radio: { pos: [0.34, 1.05, 0.72], lookAt: [-0.14, 0.80, -6.5] },
};

function CameraRig() {
  const { zone, reducedMotion } = useSnooty();
  const { camera } = useThree();
  const mouseRef = useRef({ x: 0, y: 0 });
  const lookTarget = useRef(new THREE.Vector3(0, 3.15, -3.5));
  const desiredPos = useRef(new THREE.Vector3());
  const desiredLook = useRef(new THREE.Vector3());

  useEffect(() => {
    if (reducedMotion) {
      mouseRef.current.x = 0;
      mouseRef.current.y = 0;
      return;
    }
    const onMove = (e: PointerEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [reducedMotion]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const preset = CAMERA_PRESETS[zone];
    const isRadio = zone === "radio";
    // Keep head-look subtle inside the Miata cabin so the camera never clips the A-pillar or roof
    const px = reducedMotion ? 0 : mouseRef.current.x * (isRadio ? 0.085 : 0.55);
    const py = reducedMotion ? 0 : mouseRef.current.y * (isRadio ? 0.045 : 0.28);

    desiredPos.current.set(preset.pos[0] + px, preset.pos[1] - py, preset.pos[2]);
    desiredLook.current.set(
      preset.lookAt[0] + (isRadio ? px * 14 : 0),
      preset.lookAt[1] - (isRadio ? py * 12 : 0),
      preset.lookAt[2]
    );

    const speed = reducedMotion ? 12 : isRadio ? 7.5 : 4.4;
    camera.position.lerp(desiredPos.current, Math.min(1, dt * speed));
    lookTarget.current.lerp(
      desiredLook.current,
      Math.min(1, dt * (reducedMotion ? 12 : isRadio ? 7.5 : 4.8))
    );
    camera.lookAt(lookTarget.current);

    // Smoothly widen FOV inside the 2003 Miata cabin (60°) so dash, Nardi wheel & windshield read naturally
    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const pCam = camera as THREE.PerspectiveCamera;
      const targetFov = isRadio ? 60 : 48;
      if (Math.abs(pCam.fov - targetFov) > 0.05) {
        pCam.fov = THREE.MathUtils.lerp(pCam.fov, targetFov, Math.min(1, dt * 6));
        pCam.updateProjectionMatrix();
      }
    }
  });

  return null;
}

function NocturnalLights() {
  const { reducedMotion, isContemplateMode, zone } = useSnooty();
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const boneDir = React.useMemo(() => new THREE.Color("#e8ded6"), []);
  const redDir = React.useMemo(() => new THREE.Color("#ff3a42"), []);
  const boneSky = React.useMemo(() => new THREE.Color("#6c7682"), []);
  const redSky = React.useMemo(() => new THREE.Color("#8a262c"), []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const rate = Math.min(1, dt * 2.8);
    const isRed = isContemplateMode || zone === "radio";
    if (dirRef.current) {
      dirRef.current.color.lerp(isRed ? redDir : boneDir, rate);
    }
    if (hemiRef.current) {
      hemiRef.current.color.lerp(isRed ? redSky : boneSky, rate);
    }
  });

  return (
    <>
      <ambientLight intensity={reducedMotion ? 0.45 : 0.34} color="#8a8f98" />
      <hemisphereLight ref={hemiRef} args={["#6c7682", "#141d15", 0.52]} />
      <directionalLight
        ref={dirRef}
        position={[0, 14, -12]}
        intensity={1.35}
        color="#e8ded6"
        castShadow={!reducedMotion}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
    </>
  );
}

function SceneReadySignal({ onReady }: { onReady?: () => void }) {
  const framesRef = useRef(0);
  const doneRef = useRef(false);

  useEffect(() => {
    if (!onReady) return;
    // Safety fallback so the static backdrop always fades out even on backgrounded tabs
    const fallback = window.setTimeout(() => {
      if (!doneRef.current) {
        doneRef.current = true;
        onReady();
      }
    }, 3500);
    return () => window.clearTimeout(fallback);
  }, [onReady]);

  useFrame(() => {
    if (doneRef.current || !onReady) return;
    framesRef.current += 1;
    // Wait for 3 painted WebGL frames so shaders, sky dome, and textures are live before crossfading
    if (framesRef.current >= 3) {
      doneRef.current = true;
      onReady();
    }
  });

  return null;
}

export function SnootyCanvas({ onReady }: { onReady?: () => void }) {
  const { reducedMotion, zone } = useSnooty();
  const isRadio = zone === "radio";

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows={!reducedMotion && !isRadio}
        dpr={reducedMotion ? 1 : [1, 2]}
        camera={{ position: [0, 2.35, 10.6], fov: 48, near: 0.08, far: 240 }}
        gl={(defaultProps) =>
          createSnootyRenderer({
            ...defaultProps,
            antialias: !reducedMotion,
            powerPreference: reducedMotion ? "low-power" : "high-performance",
          })
        }
      >
        <color attach="background" args={[isRadio ? "#120608" : "#080707"]} />
        {!isRadio && <fogExp2 attach="fog" args={["#0b0909", 0.021]} />}

        {/* Procedural Nocturnal Cloud & Star Sky Dome (kewl sky-shader — shifts crimson in Radio & CONTEMPLATE) */}
        <NocturnalSkyDome />

        {/* Nocturnal Moonlit Lighting Rig (shifts to crimson moonlight in Radio & CONTEMPLATE) */}
        <NocturnalLights />

        <CameraRig />

        {/* Swap cleanly between Main Highway Stage and ultra-lean Snooty Radio 2003 Miata Drive */}
        {isRadio ? (
          <SnootyRadioScene />
        ) : (
          <>
            <MoonBeam />
            <WetHighway />
            <NocturnalFlora />
            <ContemplateWebs />
            <PassingCar />
            <InteractiveEP />
            <MerchShowcase3D />
          </>
        )}

        {/* kewl Graphics Pipeline: AgX Tone Mapping, Half-Res Bloom, Dynamic Resolution & Context Recovery */}
        <GraphicsPipeline />
        <SceneReadySignal onReady={onReady} />
      </Canvas>

      {/* Lightweight CSS vignette fallback when WebGL post-processing is disabled in Lite mode */}
      {reducedMotion && (
        <div
          className="pointer-events-none fixed inset-0"
          style={{
            background:
              "radial-gradient(ellipse 75% 75% at 50% 50%, transparent 45%, rgba(0,0,0,0.62) 100%)",
          }}
        />
      )}
    </div>
  );
}
