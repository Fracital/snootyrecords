"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import { applyWetSurface } from "./engine/graphicsEngine";

/**
 * Shared perspective highway path curving gently in from the upper-right horizon
 * straight toward the viewer at z = +16 (modeled directly on the EP artwork).
 */
export function getRoadCenterX(z: number): number {
  const t = THREE.MathUtils.clamp((16 - z) / 131, 0, 1);
  return Math.pow(t, 1.75) * 11.5 + Math.sin(t * Math.PI) * 1.4;
}

function seeded(seed: number) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function WetHighway() {
  const { carStateRef, reducedMotion } = useSnooty();
  const roadMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const studMatRefs = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const restColor = useMemo(() => new THREE.Color("#e8d488"), []);
  const warmFlashColor = useMemo(() => new THREE.Color("#fff0a8"), []);
  const redFlashColor = useMemo(() => new THREE.Color("#ff2e32"), []);

  const { roadGeometry, diffuseMap, roughnessMap, bumpMap, groundMap, groundBump, groundRoughness, reflectors } = useMemo(() => {
    const zStart = 18;
    const zEnd = -115;
    const segments = 96;
    const halfWidth = 4.55;

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= segments; i++) {
      const v = i / segments;
      const z = THREE.MathUtils.lerp(zStart, zEnd, v);
      const cx = getRoadCenterX(z);

      positions.push(cx - halfWidth, 0.01, z);
      positions.push(cx + halfWidth, 0.01, z);

      normals.push(0, 1, 0, 0, 1, 0);
      uvs.push(0, v * 16, 1, v * 16);

      if (i < segments) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);

    // Emissive yellow cat's-eye studs down the double-yellow centerline
    const studs: [number, number, number][] = [];
    for (let z = 10; z >= -85; z -= 5.2) {
      studs.push([getRoadCenterX(z), 0.035, z]);
    }

    let dMap: THREE.CanvasTexture | null = null;
    let rMap: THREE.CanvasTexture | null = null;
    let bMap: THREE.CanvasTexture | null = null;
    let gMap: THREE.CanvasTexture | null = null;
    let gBump: THREE.CanvasTexture | null = null;
    let gRough: THREE.CanvasTexture | null = null;

    if (typeof document !== "undefined") {
      const rand = seeded(777);
      const w = 1024;
      const h = 1024;

      // 1. Gritty realistic asphalt diffuse texture (coarse tarmac aggregate + tire wear + hairline cracks)
      const dc = document.createElement("canvas");
      dc.width = w;
      dc.height = h;
      const dg = dc.getContext("2d")!;
      dg.fillStyle = "#1a1a1c";
      dg.fillRect(0, 0, w, h);

      // Subtle mottled asphalt patches (variation between older weathered tarmac and damp patches)
      for (let i = 0; i < 120; i++) {
        const px = rand() * w;
        const py = rand() * h;
        const pr = 30 + rand() * 110;
        const lum = rand() > 0.5 ? 36 : 14;
        const g = dg.createRadialGradient(px, py, 2, px, py, pr);
        g.addColorStop(0, `rgba(${lum},${lum},${lum + 2},0.28)`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        dg.fillStyle = g;
        dg.beginPath();
        dg.arc(px, py, pr, 0, Math.PI * 2);
        dg.fill();
      }

      // Dense fine-to-coarse crushed stone aggregate speckles
      for (let i = 0; i < 42000; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const sz = rand() > 0.86 ? 3 : rand() > 0.45 ? 2 : 1.2;
        const lum = rand() > 0.72 ? 42 + Math.floor(rand() * 34) : 12 + Math.floor(rand() * 20);
        dg.fillStyle = `rgb(${lum},${lum},${lum + 1})`;
        dg.fillRect(x, y, sz, sz);
      }

      // Subtle darker worn tire tracks in both lanes
      const trackGradL = dg.createLinearGradient(w * 0.14, 0, w * 0.40, 0);
      trackGradL.addColorStop(0, "rgba(8,8,9,0)");
      trackGradL.addColorStop(0.5, "rgba(8,8,9,0.32)");
      trackGradL.addColorStop(1, "rgba(8,8,9,0)");
      dg.fillStyle = trackGradL;
      dg.fillRect(w * 0.14, 0, w * 0.26, h);

      const trackGradR = dg.createLinearGradient(w * 0.60, 0, w * 0.86, 0);
      trackGradR.addColorStop(0, "rgba(8,8,9,0)");
      trackGradR.addColorStop(0.5, "rgba(8,8,9,0.32)");
      trackGradR.addColorStop(1, "rgba(8,8,9,0)");
      dg.fillStyle = trackGradR;
      dg.fillRect(w * 0.60, 0, w * 0.26, h);

      // Hairline weathered tarmac cracks
      dg.strokeStyle = "rgba(5,5,6,0.72)";
      dg.lineWidth = 1.6;
      for (let cIdx = 0; cIdx < 16; cIdx++) {
        let cx = rand() * w;
        let cy = rand() * h;
        dg.beginPath();
        dg.moveTo(cx, cy);
        for (let seg = 0; seg < 10; seg++) {
          cx += (rand() - 0.5) * 34;
          cy += 18 + rand() * 32;
          dg.lineTo(cx, cy);
        }
        dg.stroke();
      }

      // Weathered white shoulder fog lines
      dg.fillStyle = "rgba(222,220,216,0.76)";
      dg.fillRect(w * 0.044, 0, w * 0.017, h);
      dg.fillRect(w * 0.939, 0, w * 0.017, h);

      // Iconic Double Yellow Center Lines with subtle asphalt wear speckles through the paint
      dg.fillStyle = "rgba(218,194,114,0.84)";
      dg.fillRect(w * 0.483, 0, w * 0.012, h);
      dg.fillRect(w * 0.505, 0, w * 0.012, h);
      for (let i = 0; i < 2400; i++) {
        const y = rand() * h;
        const x = w * 0.482 + rand() * (w * 0.036);
        dg.fillStyle = "rgba(24,24,26,0.55)";
        dg.fillRect(x, y, 2, 2);
      }

      dMap = new THREE.CanvasTexture(dc);
      dMap.wrapS = THREE.ClampToEdgeWrapping;
      dMap.wrapT = THREE.RepeatWrapping;
      dMap.anisotropy = 16;
      dMap.colorSpace = THREE.SRGBColorSpace;

      // 2. Patchy Damp Roughness Map (mostly textured rough tarmac + localized damp pools catching moonlight)
      const rc = document.createElement("canvas");
      rc.width = 512;
      rc.height = 512;
      const rg = rc.getContext("2d")!;
      // Base high roughness (matte gritty tarmac, NOT mirror plastic)
      rg.fillStyle = "#c8c8c8";
      rg.fillRect(0, 0, 512, 512);

      // Gritty micro-roughness noise
      for (let i = 0; i < 14000; i++) {
        const v = 165 + Math.floor(rand() * 80);
        rg.fillStyle = `rgb(${v},${v},${v})`;
        rg.fillRect(rand() * 512, rand() * 512, 2, 2);
      }

      // Localized damp patches & tire-track moisture streaks (darker = damper sheen)
      for (let i = 0; i < 65; i++) {
        const px = 40 + rand() * 432;
        const py = rand() * 512;
        const rx = 18 + rand() * 55;
        const ry = 35 + rand() * 110;
        const grad = rg.createRadialGradient(px, py, 2, px, py, Math.max(rx, ry));
        grad.addColorStop(0, "rgba(74,74,74,0.72)");
        grad.addColorStop(0.55, "rgba(128,128,128,0.42)");
        grad.addColorStop(1, "rgba(200,200,200,0)");
        rg.save();
        rg.translate(px, py);
        rg.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
        rg.fillStyle = grad;
        rg.beginPath();
        rg.arc(0, 0, Math.max(rx, ry), 0, Math.PI * 2);
        rg.fill();
        rg.restore();
      }
      rMap = new THREE.CanvasTexture(rc);
      rMap.wrapS = THREE.ClampToEdgeWrapping;
      rMap.wrapT = THREE.RepeatWrapping;
      rMap.anisotropy = 8;

      // 3. High-Contrast Asphalt Aggregate Bump Map so light breaks realistically over gravel grain
      const bc = document.createElement("canvas");
      bc.width = 512;
      bc.height = 512;
      const bg = bc.getContext("2d")!;
      bg.fillStyle = "#808080";
      bg.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 28000; i++) {
        const v = rand() > 0.5 ? 175 + Math.floor(rand() * 75) : 25 + Math.floor(rand() * 65);
        bg.fillStyle = `rgb(${v},${v},${v})`;
        bg.fillRect(rand() * 512, rand() * 512, rand() > 0.75 ? 3 : 2, rand() > 0.75 ? 3 : 2);
      }
      bMap = new THREE.CanvasTexture(bc);
      bMap.wrapS = THREE.RepeatWrapping;
      bMap.wrapT = THREE.RepeatWrapping;
      bMap.repeat.set(2, 2);
      bMap.anisotropy = 8;

      // 4. High-Contrast Nocturnal Grass, Moss, Damp Soil & Dew-Lit Meadow Ground Maps (1024x1024)
      const gc = document.createElement("canvas");
      gc.width = 1024;
      gc.height = 1024;
      const gg = gc.getContext("2d")!;
      gg.fillStyle = "#263325";
      gg.fillRect(0, 0, 1024, 1024);

      // Large organic patches of damp earth, deep moss, and moonlit meadow turf
      for (let i = 0; i < 240; i++) {
        const px = rand() * 1024;
        const py = rand() * 1024;
        const pr = 28 + rand() * 120;
        const roll = rand();
        const grad = gg.createRadialGradient(px, py, 2, px, py, pr);
        if (roll < 0.34) {
          grad.addColorStop(0, "rgba(38, 28, 20, 0.78)"); // damp dark woodland soil
        } else if (roll < 0.68) {
          grad.addColorStop(0, "rgba(62, 88, 56, 0.68)"); // lush moss & grass patch
        } else {
          grad.addColorStop(0, "rgba(18, 26, 18, 0.72)"); // deep shadow turf
        }
        grad.addColorStop(1, "rgba(0,0,0,0)");
        gg.fillStyle = grad;
        gg.beginPath();
        gg.arc(px, py, pr, 0, Math.PI * 2);
        gg.fill();
      }

      // Coarse soil & dirt clod granulation
      for (let i = 0; i < 22000; i++) {
        const sx = rand() * 1024;
        const sy = rand() * 1024;
        const v = rand() > 0.5 ? 58 + Math.floor(rand() * 38) : 16 + Math.floor(rand() * 22);
        gg.fillStyle = `rgba(${v + 4}, ${v + 8}, ${v}, 0.55)`;
        gg.fillRect(sx, sy, 2 + rand() * 2.5, 2 + rand() * 2.5);
      }

      // Dense high-contrast layered grass blades & meadow tufts (catching moonlight clearly!)
      for (let i = 0; i < 36000; i++) {
        const gx = rand() * 1024;
        const gy = rand() * 1024;
        const len = 7 + rand() * 18;
        const ang = (rand() - 0.5) * 1.9;
        const bright = rand() > 0.68;
        const gTone = bright ? 86 + Math.floor(rand() * 58) : 34 + Math.floor(rand() * 44);
        const rTone = Math.floor(gTone * (rand() > 0.72 ? 0.88 : 0.66));
        const bTone = Math.floor(gTone * 0.64);
        gg.strokeStyle = `rgba(${rTone},${gTone},${bTone},${bright ? 0.82 : 0.68})`;
        gg.lineWidth = 1.2 + rand() * 1.5;
        gg.beginPath();
        gg.moveTo(gx, gy);
        gg.lineTo(gx + Math.sin(ang) * len, gy - Math.cos(ang) * len);
        gg.stroke();
      }

      // Fallen twigs, dry leaves & forest floor detail
      for (let i = 0; i < 1400; i++) {
        const lx = rand() * 1024;
        const ly = rand() * 1024;
        gg.fillStyle = rand() > 0.45 ? "rgba(74, 56, 38, 0.72)" : "rgba(104, 126, 94, 0.62)";
        gg.beginPath();
        gg.ellipse(lx, ly, 3 + rand() * 6, 1.5 + rand() * 3, rand() * Math.PI, 0, Math.PI * 2);
        gg.fill();
      }

      gMap = new THREE.CanvasTexture(gc);
      gMap.wrapS = THREE.RepeatWrapping;
      gMap.wrapT = THREE.RepeatWrapping;
      gMap.repeat.set(44, 44);
      gMap.anisotropy = 16;
      gMap.colorSpace = THREE.SRGBColorSpace;

      // Dedicated high-relief bump map for grass clumps & uneven soil
      const gbc = document.createElement("canvas");
      gbc.width = 512;
      gbc.height = 512;
      const gbg = gbc.getContext("2d")!;
      gbg.fillStyle = "#787878";
      gbg.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 24000; i++) {
        const bx = rand() * 512;
        const by = rand() * 512;
        const len = 5 + rand() * 13;
        const ang = (rand() - 0.5) * 2.0;
        const lum = rand() > 0.45 ? 195 + Math.floor(rand() * 58) : 20 + Math.floor(rand() * 50);
        gbg.strokeStyle = `rgb(${lum},${lum},${lum})`;
        gbg.lineWidth = 1.5 + rand() * 1.6;
        gbg.beginPath();
        gbg.moveTo(bx, by);
        gbg.lineTo(bx + Math.sin(ang) * len, by - Math.cos(ang) * len);
        gbg.stroke();
      }
      gBump = new THREE.CanvasTexture(gbc);
      gBump.wrapS = THREE.RepeatWrapping;
      gBump.wrapT = THREE.RepeatWrapping;
      gBump.repeat.set(44, 44);
      gBump.anisotropy = 8;

      // Patchy dew-damp roughness map so moonlight catches subtle damp grass glint instead of flat matte
      const grc = document.createElement("canvas");
      grc.width = 512;
      grc.height = 512;
      const grg = grc.getContext("2d")!;
      grg.fillStyle = "#dcdcdc";
      grg.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 110; i++) {
        const px = rand() * 512;
        const py = rand() * 512;
        const pr = 16 + rand() * 68;
        const grad = grg.createRadialGradient(px, py, 2, px, py, pr);
        grad.addColorStop(0, "rgba(75, 75, 75, 0.75)"); // damp dew patch
        grad.addColorStop(1, "rgba(220, 220, 220, 0)");
        grg.fillStyle = grad;
        grg.beginPath();
        grg.arc(px, py, pr, 0, Math.PI * 2);
        grg.fill();
      }
      gRough = new THREE.CanvasTexture(grc);
      gRough.wrapS = THREE.RepeatWrapping;
      gRough.wrapT = THREE.RepeatWrapping;
      gRough.repeat.set(44, 44);
    }

    return {
      roadGeometry: geo,
      diffuseMap: dMap,
      roughnessMap: rMap,
      bumpMap: bMap,
      groundMap: gMap,
      groundBump: gBump,
      groundRoughness: gRough,
      reflectors: studs,
    };
  }, []);

  // Apply kewl's world-space wet asphalt & rainwater puddle reflection shader patch
  useEffect(() => {
    if (roadMatRef.current) {
      applyWetSurface(roadMatRef.current, {
        porosity: 0.52,
        puddles: !reducedMotion,
      });
    }
  }, [reducedMotion]);

  // Retroreflective cat's-eye studs flare up brightly in sequence as the passing car's headlights sweep over them
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const car = carStateRef.current;
    const flashCol = car.isRed ? redFlashColor : warmFlashColor;

    reflectors.forEach((pos, idx) => {
      const mat = studMatRefs.current[idx];
      if (!mat) return;
      const studZ = pos[2];
      // Car drives along +Z toward viewer: studs ahead of the headlights have distAhead > 0
      const distAhead = studZ - (car.z + 2.5);
      let targetIntensity = 0.35;

      if (car.active && distAhead > -1.0 && distAhead < 46) {
        // Sharp retroreflective bloom peak between 2m and 28m ahead of the headlights
        const nearRamp = THREE.MathUtils.smoothstep(distAhead, -1.0, 2.5);
        const farFalloff = 1 - THREE.MathUtils.smoothstep(distAhead, 14, 46);
        targetIntensity = 0.35 + nearRamp * farFalloff * 5.6;
      }

      mat.emissiveIntensity = THREE.MathUtils.lerp(mat.emissiveIntensity, targetIntensity, dt * 11);
      mat.emissive.lerp(targetIntensity > 0.9 ? flashCol : restColor, dt * 10);
    });
  });

  return (
    <group>
      {/* Textured damp grassy meadow & forest floor extending across highway fields & stump clearing */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -45]} receiveShadow>
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial
          color="#ffffff"
          map={groundMap ?? undefined}
          bumpMap={groundBump ?? undefined}
          bumpScale={0.42}
          roughnessMap={groundRoughness ?? undefined}
          roughness={0.84}
          metalness={0.04}
        />
      </mesh>

      {/* Textured Damp Gritty Asphalt Highway + World-Space Rainwater Puddle Reflections */}
      <mesh geometry={roadGeometry} receiveShadow>
        <meshPhysicalMaterial
          ref={roadMatRef}
          key={reducedMotion ? "road-lite" : "road-puddles"}
          map={diffuseMap ?? undefined}
          roughnessMap={roughnessMap ?? undefined}
          bumpMap={bumpMap ?? undefined}
          bumpScale={0.085}
          roughness={0.82}
          metalness={0.06}
          clearcoat={0.34}
          clearcoatRoughness={0.46}
          reflectivity={0.65}
        />
      </mesh>

      {/* Retroreflective cat's-eye studs down the double-yellow seam (flare brightly in passing headlights!) */}
      {reflectors.map((pos, i) => (
        <mesh key={i} position={pos}>
          <boxGeometry args={[0.15, 0.035, 0.16]} />
          <meshStandardMaterial
            ref={(el) => {
              studMatRefs.current[i] = el;
            }}
            color="#f5e396"
            emissive="#e8d488"
            emissiveIntensity={0.35}
            roughness={0.2}
            metalness={0.4}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}
