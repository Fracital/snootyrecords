"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useAnimations, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useSnooty } from "@/context/SnootyContext";

const SPIDER_MODEL_URL = "/models/recluse_spider.glb";

/**
 * Generates a realistic, high-detail transparent orb-weaver cobweb texture
 * with radial spokes and organic sagging spiral silk threads.
 */
export function createCobwebTexture(dense = true): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.47;
  const spokes = dense ? 18 : 13;

  const angles: number[] = [];
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + Math.sin(i * 3.1) * 0.08;
    angles.push(a);
    const len = maxR * (0.88 + Math.sin(i * 1.9) * 0.12);
    g.strokeStyle = dense ? "rgba(244, 238, 235, 0.88)" : "rgba(238, 228, 224, 0.62)";
    g.lineWidth = dense ? 2.1 : 1.4;
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    g.stroke();
  }

  const rings = dense ? 14 : 9;
  for (let rIdx = 1; rIdx <= rings; rIdx++) {
    const f = rIdx / rings;
    const rad = Math.pow(f, 1.15) * maxR * 0.92;
    const alpha = dense ? 0.58 + (1 - f) * 0.36 : 0.3 + (1 - f) * 0.34;
    g.strokeStyle = `rgba(248, 242, 238, ${alpha.toFixed(2)})`;
    g.lineWidth = dense ? (rIdx % 3 === 0 ? 2.0 : 1.45) : rIdx % 3 === 0 ? 1.35 : 0.95;

    for (let i = 0; i < spokes; i++) {
      const a1 = angles[i];
      const a2 = angles[(i + 1) % spokes];
      const r1 = rad * (0.94 + Math.sin(i * 2.3 + rIdx) * 0.06);
      const r2 = rad * (0.94 + Math.sin((i + 1) * 2.3 + rIdx) * 0.06);
      const x1 = cx + Math.cos(a1) * r1;
      const y1 = cy + Math.sin(a1) * r1;
      const x2 = cx + Math.cos(a2) * r2;
      const y2 = cy + Math.sin(a2) * r2;
      const midX = (x1 + x2) * 0.5;
      const midY = (y1 + y2) * 0.5;
      const pullX = midX + (cx - midX) * 0.12;
      const pullY = midY + (cy - midY) * 0.12;

      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo(pullX, pullY, x2, y2);
      g.stroke();
    }
  }

  const hub = g.createRadialGradient(cx, cy, 2, cx, cy, 48);
  hub.addColorStop(0, "rgba(255,244,240,0.34)");
  hub.addColorStop(1, "rgba(255,244,240,0)");
  g.fillStyle = hub;
  g.beginPath();
  g.arc(cx, cy, 48, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Animated Sketchfab "Recluse Spider" by Borealopelta (/public/models/recluse_spider.glb).
 * Uses SkeletonUtils.clone so multiple spiders animate independently with built-in skeletal clips.
 */
function RecluseSpiderModel({
  targetSize = 0.85,
  animSpeed = 0.85,
}: {
  targetSize?: number;
  animSpeed?: number;
}) {
  const { scene, animations } = useGLTF(SPIDER_MODEL_URL);
  const animRootRef = useRef<THREE.Group>(null);

  const { cloned, offset, normScale } = useMemo(() => {
    const c = cloneSkinned(scene);
    c.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });

    c.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(c);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const s = targetSize / maxDim;
    return {
      cloned: c,
      normScale: s,
      offset: new THREE.Vector3(-center.x * s, -center.y * s, -center.z * s),
    };
  }, [scene, targetSize]);

  const { actions } = useAnimations(animations, animRootRef);

  useEffect(() => {
    const idleAction =
      actions["recluse_spider_idle"] ??
      actions["recluse_spider_walk"] ??
      Object.values(actions)[0];
    if (idleAction) {
      idleAction.reset().fadeIn(0.3).play();
      idleAction.timeScale = animSpeed;
    }
    return () => {
      idleAction?.fadeOut(0.2);
    };
  }, [actions, animSpeed]);

  return (
    <group ref={animRootRef}>
      <primitive object={cloned} scale={normScale} position={offset} />
    </group>
  );
}

useGLTF.preload(SPIDER_MODEL_URL);

/**
 * Exported animated 3D Recluse Spider wrapper used both in the flanking trees
 * and perched on the CONTEMPLATE vinyl sleeve.
 */
export function Spider3D({
  scale = 1,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: {
  scale?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const { reducedMotion } = useSnooty();
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <Suspense fallback={null}>
        <RecluseSpiderModel targetSize={0.95} animSpeed={reducedMotion ? 0 : 0.85} />
      </Suspense>
    </group>
  );
}

/**
 * Environmental tree cobwebs & 2 dangling animated Recluse Spiders that appear smoothly
 * in the flanking highway trees whenever CONTEMPLATE (SNTY-002) is active.
 *
 * Credit: "Recluse Spider" by Borealopelta (https://sketchfab.com/3d-models/recluse-spider-8a712f1ebaba430080a0c444899d4adc)
 */
export function ContemplateWebs() {
  const { isContemplateMode, reducedMotion } = useSnooty();
  const rootRef = useRef<THREE.Group>(null);
  const fadeRef = useRef(0);
  const danglingRefs = useRef<(THREE.Group | null)[]>([]);

  const webTex = useMemo(() => createCobwebTexture(true), []);

  const webMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: webTex ?? undefined,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        color: new THREE.Color("#ece2de"),
      }),
    [webTex]
  );

  const silkLineMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: "#e6d2ce",
        transparent: true,
        opacity: 0,
      }),
    []
  );

  const treeWebs = useMemo(
    () => [
      { pos: [-5.6, 5.2, -3.2] as [number, number, number], rot: [0.1, 0.55, 0.12] as [number, number, number], size: 4.8 },
      { pos: [5.8, 5.4, -3.8] as [number, number, number], rot: [-0.08, -0.58, -0.15] as [number, number, number], size: 5.2 },
      { pos: [-4.9, 6.1, -10.3] as [number, number, number], rot: [0.05, 0.25, 0.08] as [number, number, number], size: 3.6 },
      { pos: [7.1, 3.8, -8.5] as [number, number, number], rot: [0.04, -0.45, 0.1] as [number, number, number], size: 4.2 },
      { pos: [-7.0, 3.6, -7.8] as [number, number, number], rot: [-0.06, 0.42, -0.08] as [number, number, number], size: 4.0 },
    ],
    []
  );

  const danglingSpiders = useMemo(
    () => [
      { anchor: [-4.5, 7.6, -2.2] as [number, number, number], drop: 2.7, phase: 0.4, scale: 1.05 },
      { anchor: [4.8, 7.7, -2.6] as [number, number, number], drop: 2.9, phase: 2.1, scale: 1.1 },
    ],
    []
  );

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const wantWebs = isContemplateMode;
    fadeRef.current = THREE.MathUtils.lerp(fadeRef.current, wantWebs ? 1 : 0, dt * 2.4);

    if (rootRef.current) {
      rootRef.current.visible = fadeRef.current > 0.015;
    }
    webMat.opacity = fadeRef.current * 0.94;
    silkLineMat.opacity = fadeRef.current * 0.68;

    const t = state.clock.elapsedTime;
    danglingSpiders.forEach((sp, i) => {
      const grp = danglingRefs.current[i];
      if (!grp) return;
      const swayY = reducedMotion ? 0 : Math.sin(t * 1.1 + sp.phase) * 0.26 * fadeRef.current;
      const swayX = reducedMotion ? 0 : Math.sin(t * 0.7 + sp.phase) * 0.12;
      const curDrop = sp.drop * fadeRef.current + swayY;
      grp.position.set(sp.anchor[0] + swayX, sp.anchor[1] - curDrop, sp.anchor[2]);
      grp.rotation.y = reducedMotion ? 0 : Math.sin(t * 0.9 + sp.phase) * 0.55;
      grp.scale.setScalar(sp.scale * Math.max(0.01, fadeRef.current));
    });
  });

  return (
    <group ref={rootRef} visible={false}>
      {treeWebs.map((w, i) => (
        <mesh key={`tw-${i}`} position={w.pos} rotation={w.rot} material={webMat}>
          <planeGeometry args={[w.size, w.size]} />
        </mesh>
      ))}

      {danglingSpiders.map((sp, i) => (
        <group key={`ds-${i}`}>
          <mesh
            position={[sp.anchor[0], sp.anchor[1] - sp.drop * 0.5, sp.anchor[2]]}
            material={silkLineMat}
          >
            <cylinderGeometry args={[0.008, 0.008, sp.drop + 0.6, 4]} />
          </mesh>
          <group
            ref={(el) => {
              danglingRefs.current[i] = el;
            }}
            position={sp.anchor}
          >
            <Spider3D rotation={[Math.PI * 0.45, 0, 0]} />
          </group>
        </group>
      ))}
    </group>
  );
}
