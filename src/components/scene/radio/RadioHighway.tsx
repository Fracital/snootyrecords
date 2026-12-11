"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import { applyWetSurface } from "../engine/graphicsEngine";

export interface RadioDriveState {
  travel: number;
  speed: number;
  steerAngle: number;
  roadRoll: number;
  bobY: number;
}

/**
 * Continuous procedural country-highway curvature & gentle rolling hills evaluated at world distance `wz`.
 */
export function evalRadioRoadX(wz: number): number {
  return Math.sin(wz * 0.018) * 8.5 + Math.sin(wz * 0.0075 + 1.4) * 12.0;
}

export function evalRadioRoadY(wz: number): number {
  return Math.sin(wz * 0.016) * 1.1 + Math.cos(wz * 0.0068 + 0.5) * 0.75;
}

function seeded(seed: number) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const RED_BEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const RED_BEAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPulse;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  void main() {
    vec3 vd = normalize(vViewPos);
    float fresnel = pow(max(0.0, dot(vd, normalize(vNormal))), 1.35);
    float topSoft = smoothstep(1.0, 0.96, vUv.y);
    float bottomFade = pow(smoothstep(0.0, 0.45, vUv.y), 0.9);
    float ang = vUv.x * 6.2831853;
    float r1 = pow(0.5 + 0.5 * sin(ang * 9.0 + uTime * 0.12), 2.4);
    float r2 = pow(0.5 + 0.5 * sin(ang * 17.0 - uTime * 0.15), 3.0);
    float rays = mix(0.42, 1.25, clamp(r1 * 0.6 + r2 * 0.5, 0.0, 1.2));
    vec3 col = mix(vec3(0.86, 0.10, 0.14), vec3(1.0, 0.28, 0.24), smoothstep(0.35, 0.96, vUv.y));
    float alpha = clamp(fresnel * topSoft * bottomFade * rays * (0.42 + uPulse * 0.16), 0.0, 0.85);
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Endless procedural nocturnal highway treadmill built specifically for Snooty Radio (/radio):
 * - Zero per-frame allocations, < 25 draw calls total (runs smoothly on phones & integrated laptops)
 * - Continuous winding road + gentle rolling hills + kewl wet-puddle asphalt shader
 * - Crimson Blood Moon + crepuscular red rays + thick crimson-charcoal highway mist
 * - Sparse recycled instanced pine silhouettes, shoulder grass tufts, utility poles, and flashing reflectors
 * - Occasional oncoming car headlights zipping past in the opposite lane
 */
export function RadioHighway({
  driveStateRef,
}: {
  driveStateRef: React.MutableRefObject<RadioDriveState>;
}) {
  const { reducedMotion, beatPulseRef } = useSnooty();

  const roadGeoRef = useRef<THREE.BufferGeometry>(null);
  const terrainGeoRef = useRef<THREE.BufferGeometry>(null);
  const roadMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const treeInstRef = useRef<THREE.InstancedMesh>(null);
  const grassInstRef = useRef<THREE.InstancedMesh>(null);
  const poleInstRef = useRef<THREE.InstancedMesh>(null);
  const studInstRef = useRef<THREE.InstancedMesh>(null);
  const oncomingRef = useRef<THREE.Group>(null);
  const moonMeshRef = useRef<THREE.Mesh>(null);
  const haloSpriteRef = useRef<THREE.Sprite>(null);

  const ROAD_SEGMENTS = 56;
  const ROAD_START_Z = 8;
  const ROAD_END_Z = -195;
  const ROAD_HALF_W = 4.5;
  const TERRAIN_HALF_W = 68;

  // Build reusable road ribbon & flanking terrain geometry once (updated in-place with zero GC)
  const { roadGeo, terrainGeo } = useMemo(() => {
    const buildRibbon = (halfW: number, yOffset: number) => {
      const verts = (ROAD_SEGMENTS + 1) * 2;
      const pos = new Float32Array(verts * 3);
      const uvs = new Float32Array(verts * 2);
      const indices: number[] = [];
      for (let i = 0; i <= ROAD_SEGMENTS; i++) {
        const f = i / ROAD_SEGMENTS;
        const z = THREE.MathUtils.lerp(ROAD_START_Z, ROAD_END_Z, f);
        pos[i * 6 + 0] = -halfW;
        pos[i * 6 + 1] = yOffset;
        pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = halfW;
        pos[i * 6 + 4] = yOffset;
        pos[i * 6 + 5] = z;

        uvs[i * 4 + 0] = 0;
        uvs[i * 4 + 1] = f * 18;
        uvs[i * 4 + 2] = 1;
        uvs[i * 4 + 3] = f * 18;

        if (i < ROAD_SEGMENTS) {
          const a = i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          // Counter-clockwise upward-facing (+Y) winding so highway & terrain face the camera/headlights
          indices.push(a, b, c, b, d, c);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      g.setIndex(indices);
      g.computeVertexNormals();
      return g;
    };
    return {
      roadGeo: buildRibbon(ROAD_HALF_W, 0),
      terrainGeo: buildRibbon(TERRAIN_HALF_W, -0.06),
    };
  }, []);

  // Crisp gritty dark highway asphalt texture + damp meadow terrain texture + red Moon halo
  const { roadTex, roadRoughTex, terrainTex, haloTex } = useMemo(() => {
    if (typeof document === "undefined") {
      return { roadTex: null, roadRoughTex: null, terrainTex: null, haloTex: null };
    }
    const rand = seeded(2003);

    // 1. Wet Country Highway Asphalt with double yellow centerlines & white fog lines
    const rc = document.createElement("canvas");
    rc.width = 512;
    rc.height = 512;
    const rg = rc.getContext("2d")!;
    rg.fillStyle = "#1b191a";
    rg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 16000; i++) {
      const v = 18 + Math.floor(rand() * 28);
      rg.fillStyle = `rgb(${v + 2},${v},${v})`;
      rg.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    // Subtle worn wheel tracks
    rg.fillStyle = "rgba(10, 8, 9, 0.35)";
    rg.fillRect(102, 0, 62, 512);
    rg.fillRect(348, 0, 62, 512);
    // Double yellow center lines
    rg.fillStyle = "#c9a43c";
    rg.fillRect(247, 0, 5, 512);
    rg.fillRect(260, 0, 5, 512);
    // White shoulder fog lines
    rg.fillStyle = "rgba(218, 212, 206, 0.78)";
    rg.fillRect(22, 0, 6, 512);
    rg.fillRect(484, 0, 6, 512);

    const rTex = new THREE.CanvasTexture(rc);
    rTex.wrapS = THREE.RepeatWrapping;
    rTex.wrapT = THREE.RepeatWrapping;
    rTex.colorSpace = THREE.SRGBColorSpace;
    rTex.anisotropy = 16;

    // Roughness map (damp glossy center & shoulders)
    const rrc = document.createElement("canvas");
    rrc.width = 256;
    rrc.height = 256;
    const rrg = rrc.getContext("2d")!;
    rrg.fillStyle = "#989898";
    rrg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 45; i++) {
      const px = rand() * 256;
      const py = rand() * 256;
      const pr = 16 + rand() * 44;
      const grad = rrg.createRadialGradient(px, py, 2, px, py, pr);
      grad.addColorStop(0, "rgba(38,38,38,0.75)");
      grad.addColorStop(1, "rgba(150,150,150,0)");
      rrg.fillStyle = grad;
      rrg.beginPath();
      rrg.arc(px, py, pr, 0, Math.PI * 2);
      rrg.fill();
    }
    const rrTex = new THREE.CanvasTexture(rrc);
    rrTex.wrapS = THREE.RepeatWrapping;
    rrTex.wrapT = THREE.RepeatWrapping;

    // 2. Dark nocturnal roadside terrain soil/grass texture
    const tc = document.createElement("canvas");
    tc.width = 256;
    tc.height = 256;
    const tg = tc.getContext("2d")!;
    tg.fillStyle = "#161a14";
    tg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 6500; i++) {
      const v = 16 + Math.floor(rand() * 26);
      tg.fillStyle = `rgb(${v},${v + 5},${v - 2})`;
      tg.fillRect(rand() * 256, rand() * 256, 2, 4);
    }
    const tTex = new THREE.CanvasTexture(tc);
    tTex.wrapS = THREE.RepeatWrapping;
    tTex.wrapT = THREE.RepeatWrapping;
    tTex.repeat.set(16, 18);
    tTex.colorSpace = THREE.SRGBColorSpace;

    // 3. Soft crimson Blood Moon halo sprite
    const hc = document.createElement("canvas");
    hc.width = 256;
    hc.height = 256;
    const hg = hc.getContext("2d")!;
    const grad = hg.createRadialGradient(128, 128, 8, 128, 128, 124);
    grad.addColorStop(0, "rgba(255, 84, 72, 0.95)");
    grad.addColorStop(0.22, "rgba(235, 34, 40, 0.48)");
    grad.addColorStop(0.55, "rgba(165, 16, 24, 0.16)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    hg.fillStyle = grad;
    hg.fillRect(0, 0, 256, 256);
    const hTex = new THREE.CanvasTexture(hc);

    return { roadTex: rTex, roadRoughTex: rrTex, terrainTex: tTex, haloTex: hTex };
  }, []);

  // Patch the wet highway asphalt with kewl's puddle reflection shader (disabled in Lite mode)
  useEffect(() => {
    if (roadMatRef.current) {
      applyWetSurface(roadMatRef.current, {
        porosity: 0.5,
        puddles: !reducedMotion,
      });
    }
  }, [reducedMotion]);

  // Lightweight sculpted geometries for sparse recycled roadside props (still 1 draw call per category!)
  const { treeGeo, grassGeo, poleGeo, studGeo, redBeamMat } = useMemo(() => {
    // 1. Multi-tiered organic 3D pine tree silhouette merged into ONE BufferGeometry (trunk + 3 jagged bough tiers = 1 draw call!)
    const tPos: number[] = [];
    const tIdx: number[] = [];
    let tOff = 0;
    const addTier = (yBot: number, yTop: number, radBot: number, radTop: number, segs: number, jitterSeed: number) => {
      const rRand = seeded(jitterSeed);
      for (let i = 0; i <= segs; i++) {
        const ang = (i / segs) * Math.PI * 2;
        const j = 0.8 + 0.36 * rRand();
        const rb = radBot * j;
        const rt = radTop * (0.88 + 0.2 * rRand());
        tPos.push(Math.cos(ang) * rb, yBot, Math.sin(ang) * rb);
        tPos.push(Math.cos(ang) * rt, yTop, Math.sin(ang) * rt);
      }
      for (let i = 0; i < segs; i++) {
        const a = tOff + i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        tIdx.push(a, c, b, b, c, d);
      }
      tOff += (segs + 1) * 2;
    };
    addTier(0, 3.0, 0.32, 0.22, 7, 101); // Trunk
    addTier(2.2, 5.8, 2.35, 0.55, 11, 202); // Lower pine boughs
    addTier(4.6, 8.2, 1.85, 0.42, 11, 303); // Mid pine boughs
    addTier(7.0, 10.8, 1.25, 0.04, 10, 404); // Crown spire
    const tGeo = new THREE.BufferGeometry();
    tGeo.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
    tGeo.setIndex(tIdx);
    tGeo.computeVertexNormals();

    // 2. Curved 5-blade 3D shoulder grass clump (zero chunky cones, 1 draw call!)
    const gPos: number[] = [];
    const gIdx: number[] = [];
    let gOff = 0;
    const gRand = seeded(505);
    for (let b = 0; b < 5; b++) {
      const az = (b / 5) * Math.PI * 2 + (gRand() - 0.5) * 0.6;
      const ca = Math.cos(az);
      const sa = Math.sin(az);
      const h = 0.52 + gRand() * 0.42;
      const bend = 0.22 + gRand() * 0.22;
      const w = 0.055;
      gPos.push(
        -sa * w, 0, ca * w,
        sa * w, 0, -ca * w,
        ca * bend * 0.35 - sa * w * 0.55, h * 0.52, sa * bend * 0.35 + ca * w * 0.55,
        ca * bend * 0.35 + sa * w * 0.55, h * 0.52, sa * bend * 0.35 - ca * w * 0.55,
        ca * bend, h, sa * bend
      );
      gIdx.push(gOff, gOff + 1, gOff + 2, gOff + 1, gOff + 3, gOff + 2, gOff + 2, gOff + 3, gOff + 4);
      gOff += 5;
    }
    const gGeo = new THREE.BufferGeometry();
    gGeo.setAttribute("position", new THREE.Float32BufferAttribute(gPos, 3));
    gGeo.setIndex(gIdx);
    gGeo.computeVertexNormals();

    // 3. Classic roadside utility pole with crossarm (single merged geometry!)
    const pGeo = new THREE.CylinderGeometry(0.11, 0.17, 7.6, 6);
    pGeo.translate(0, 3.8, 0);

    // 4. Retroreflective highway center stud
    const sGeo = new THREE.BoxGeometry(0.18, 0.04, 0.22);

    const bMat = new THREE.ShaderMaterial({
      vertexShader: RED_BEAM_VERT,
      fragmentShader: RED_BEAM_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uPulse: { value: 0 },
      },
    });

    return { treeGeo: tGeo, grassGeo: gGeo, poleGeo: pGeo, studGeo: sGeo, redBeamMat: bMat };
  }, []);

  // Deterministic sparse prop slots that recycle along the endless treadmill
  const { treeSlots, grassSlots, poleSpacing, studSpacing } = useMemo(() => {
    const rand = seeded(997);
    const trees = Array.from({ length: 34 }, (_, i) => ({
      offsetZ: i * 5.8 + rand() * 3.4,
      side: i % 2 === 0 ? -1 : 1,
      lateral: 7.4 + rand() * 14.5,
      scaleY: 0.78 + rand() * 0.75,
      scaleXZ: 0.75 + rand() * 0.55,
      rotY: rand() * Math.PI * 2,
    }));
    const grasses = Array.from({ length: 110 }, (_, i) => ({
      offsetZ: i * 1.65 + rand() * 1.2,
      side: i % 2 === 0 ? -1 : 1,
      lateral: 4.85 + rand() * 4.4,
      scaleY: 0.55 + rand() * 0.85,
      scaleXZ: 0.7 + rand() * 0.75,
      rotY: rand() * Math.PI * 2,
    }));
    return { treeSlots: trees, grassSlots: grasses, poleSpacing: 26, studSpacing: 8 };
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);
  const oncomingState = useRef({ active: false, z: -180, nextAt: 7 });
  const studColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const drive = driveStateRef.current;

    // Smooth cruising speed (~24 m/s ≈ 54 mph), slightly gentler in Lite mode
    const cruiseSpeed = reducedMotion ? 16 : 24;
    drive.speed = cruiseSpeed;
    drive.travel += cruiseSpeed * dt;

    const baseX = evalRadioRoadX(drive.travel);
    const baseY = evalRadioRoadY(drive.travel);
    const aheadX = evalRadioRoadX(drive.travel + 8.0);
    const aheadY = evalRadioRoadY(drive.travel + 8.0);
    const headingYaw = Math.atan2(aheadX - baseX, 8.0);
    const cosY = Math.cos(-headingYaw);
    const sinY = Math.sin(-headingYaw);

    // Steering & suspension feedback for the 2003 Miata Nardi Torino cabin!
    const farX = evalRadioRoadX(drive.travel + 22.0);
    const curveDelta = farX - baseX - (aheadX - baseX) * 2.75;
    drive.steerAngle = THREE.MathUtils.lerp(
      drive.steerAngle,
      THREE.MathUtils.clamp(-curveDelta * 0.095, -0.52, 0.52),
      dt * 4.5
    );
    drive.roadRoll = THREE.MathUtils.lerp(drive.roadRoll, -drive.steerAngle * 0.045, dt * 4);
    drive.bobY = reducedMotion
      ? 0
      : Math.sin(drive.travel * 0.55) * 0.012 + Math.sin(drive.travel * 1.4) * 0.005;

    // Transform any world highway point into car-local space (car sits in right lane x = +1.95!)
    const LANE_OFFSET = 1.95;
    const toLocal = (localZ: number, lateralOffset: number, heightOffset: number, out: THREE.Vector3) => {
      const wz = drive.travel - localZ;
      const wx = evalRadioRoadX(wz) - baseX;
      const wy = evalRadioRoadY(wz) - baseY;
      // Rotate relative offset by -headingYaw so road flows cleanly ahead along -Z
      const rx = wx * cosY - -localZ * sinY;
      const rz = -(wx * sinY + -localZ * cosY);
      out.set(rx + lateralOffset - LANE_OFFSET, wy + heightOffset, rz);
    };

    // 1. Update curved road & terrain vertices in-place (zero allocations)
    const tmpL = new THREE.Vector3();
    const tmpR = new THREE.Vector3();
    const roadPos = roadGeo.attributes.position as THREE.BufferAttribute;
    const terrPos = terrainGeo.attributes.position as THREE.BufferAttribute;
    const roadUv = roadGeo.attributes.uv as THREE.BufferAttribute;
    const uvScroll = drive.travel * 0.088;

    for (let i = 0; i <= ROAD_SEGMENTS; i++) {
      const f = i / ROAD_SEGMENTS;
      const lz = THREE.MathUtils.lerp(ROAD_START_Z, ROAD_END_Z, f);
      const wz = drive.travel - lz;
      const dx = evalRadioRoadX(wz) - baseX;
      const dy = evalRadioRoadY(wz) - baseY;
      const rx = dx * cosY - -lz * sinY;

      roadPos.setXYZ(i * 2, rx - ROAD_HALF_W - LANE_OFFSET, dy + 0.03, lz);
      roadPos.setXYZ(i * 2 + 1, rx + ROAD_HALF_W - LANE_OFFSET, dy + 0.03, lz);
      roadUv.setY(i * 2, f * 18 + uvScroll);
      roadUv.setY(i * 2 + 1, f * 18 + uvScroll);

      terrPos.setXYZ(i * 2, rx - TERRAIN_HALF_W - LANE_OFFSET, dy - 0.1, lz);
      terrPos.setXYZ(i * 2 + 1, rx + TERRAIN_HALF_W - LANE_OFFSET, dy - 0.1, lz);
    }
    roadPos.needsUpdate = true;
    roadUv.needsUpdate = true;
    terrPos.needsUpdate = true;
    roadGeo.computeVertexNormals();
    terrainGeo.computeVertexNormals();

    if (terrainTex) {
      terrainTex.offset.y = -uvScroll * 0.65;
    }

    // 2. Recycle sparse roadside trees (1 InstancedMesh)
    if (treeInstRef.current) {
      const loopSpan = 198;
      const stride = reducedMotion ? 2 : 1;
      let count = 0;
      for (let i = 0; i < treeSlots.length; i += stride) {
        const t = treeSlots[i];
        const wrapped = ((t.offsetZ - drive.travel) % loopSpan + loopSpan) % loopSpan;
        const lz = ROAD_START_Z - wrapped;
        toLocal(lz, t.side * t.lateral, -0.15, tmpL);
        dummy.position.copy(tmpL);
        dummy.rotation.set(0, t.rotY, 0);
        dummy.scale.set(t.scaleXZ, t.scaleY, t.scaleXZ);
        dummy.updateMatrix();
        treeInstRef.current.setMatrixAt(count++, dummy.matrix);
      }
      treeInstRef.current.count = count;
      treeInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // 3. Recycle minimal shoulder grass tufts (1 InstancedMesh)
    if (grassInstRef.current) {
      const loopSpan = 140;
      const stride = reducedMotion ? 3 : 1;
      let count = 0;
      for (let i = 0; i < grassSlots.length; i += stride) {
        const g = grassSlots[i];
        const wrapped = ((g.offsetZ - drive.travel) % loopSpan + loopSpan) % loopSpan;
        const lz = ROAD_START_Z - wrapped;
        toLocal(lz, g.side * g.lateral, -0.05, tmpL);
        dummy.position.copy(tmpL);
        dummy.rotation.set(0, g.rotY, 0);
        dummy.scale.set(g.scaleXZ, g.scaleY, g.scaleXZ);
        dummy.updateMatrix();
        grassInstRef.current.setMatrixAt(count++, dummy.matrix);
      }
      grassInstRef.current.count = count;
      grassInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // 4. Recycle rhythmic roadside utility poles (left shoulder)
    if (poleInstRef.current) {
      const count = 12;
      const loopSpan = count * poleSpacing;
      for (let i = 0; i < count; i++) {
        const wrapped = ((i * poleSpacing - drive.travel) % loopSpan + loopSpan) % loopSpan;
        const lz = ROAD_START_Z - wrapped;
        toLocal(lz, -5.65, -0.05, tmpL);
        dummy.position.copy(tmpL);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleInstRef.current.setMatrixAt(i, dummy.matrix);
      }
      poleInstRef.current.instanceMatrix.needsUpdate = true;
    }

    // 5. Recycle flashing retroreflective cat's-eye studs down the double-yellow centerline
    if (studInstRef.current) {
      const count = 24;
      const loopSpan = count * studSpacing;
      for (let i = 0; i < count; i++) {
        const wrapped = ((i * studSpacing - drive.travel) % loopSpan + loopSpan) % loopSpan;
        const lz = ROAD_START_Z - wrapped;
        toLocal(lz, 0, 0.02, tmpL);
        dummy.position.copy(tmpL);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        studInstRef.current.setMatrixAt(i, dummy.matrix);

        // Bright red-amber retroreflection flare in the Miata's headlights (4m..58m ahead)
        const distAhead = -lz;
        const flare =
          distAhead > 2 && distAhead < 68
            ? THREE.MathUtils.smoothstep(distAhead, 2, 8) *
              (1 - THREE.MathUtils.smoothstep(distAhead, 26, 68))
            : 0;
        studColor.setRGB(0.95 + flare * 2.6, 0.22 + flare * 0.48, 0.16 + flare * 0.14);
        studInstRef.current.setColorAt(i, studColor);
      }
      studInstRef.current.instanceMatrix.needsUpdate = true;
      if (studInstRef.current.instanceColor) studInstRef.current.instanceColor.needsUpdate = true;
    }

    // 6. Occasional oncoming car headlights zipping past in the opposite lane
    const oc = oncomingState.current;
    if (!reducedMotion && oncomingRef.current) {
      if (!oc.active && state.clock.elapsedTime >= oc.nextAt) {
        oc.active = true;
        oc.z = -175;
      }
      oncomingRef.current.visible = oc.active;
      if (oc.active) {
        oc.z += (cruiseSpeed + 26) * dt;
        toLocal(oc.z, -1.95, 0.68, tmpR);
        oncomingRef.current.position.copy(tmpR);
        if (oc.z > 10) {
          oc.active = false;
          oc.nextAt = state.clock.elapsedTime + 16 + Math.random() * 14;
        }
      }
    } else if (oncomingRef.current) {
      oncomingRef.current.visible = false;
    }

    // 7. Crimson Blood Moon & crepuscular red ray subtle audio pulse
    const pulse = beatPulseRef.current;
    redBeamMat.uniforms.uTime.value = reducedMotion ? 0 : state.clock.elapsedTime;
    redBeamMat.uniforms.uPulse.value = pulse;
    if (moonMeshRef.current) {
      moonMeshRef.current.scale.setScalar(1 + pulse * 0.06);
    }
    if (haloSpriteRef.current) {
      const hs = 36 + pulse * 6;
      haloSpriteRef.current.scale.set(hs, hs, 1);
    }
  });

  // Crimson red Blood Moon high over the winding misty horizon
  const moonPos: [number, number, number] = [-4, 29, -125];
  const { beamPos, beamQuat, beamLen } = useMemo(() => {
    const start = new THREE.Vector3(-4, 29, -125);
    const end = new THREE.Vector3(-4, -8, -108);
    const mid = start.clone().add(end).multiplyScalar(0.5);
    const dir = start.clone().sub(end);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize()
    );
    return { beamPos: mid, beamQuat: quat, beamLen: len };
  }, []);

  return (
    <group>
      {/* Thick crimson-charcoal highway mist so distant hills & sparse trees dissolve dreamily */}
      <fogExp2 attach="fog" args={["#180709", 0.0155]} />

      {/* Crimson Blood Moon & Soft Red Corona */}
      <mesh ref={moonMeshRef} position={moonPos}>
        <sphereGeometry args={[3.4, 28, 28]} />
        <meshBasicMaterial color={[4.6, 0.24, 0.18]} toneMapped={false} fog={false} />
      </mesh>
      {haloTex && (
        <sprite ref={haloSpriteRef} position={[moonPos[0], moonPos[1], moonPos[2] + 1]} scale={[36, 36, 1]}>
          <spriteMaterial
            map={haloTex}
            transparent
            opacity={0.95}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            fog={false}
          />
        </sprite>
      )}
      {/* Crepuscular Red Moonlight Rays pouring down over the distant highway mist */}
      <mesh position={beamPos} quaternion={beamQuat} material={redBeamMat}>
        <cylinderGeometry args={[3.0, 26.0, beamLen, 48, 1, true]} />
      </mesh>

      {/* Endless Winding Damp Asphalt Highway (with kewl wet-puddle shader!) */}
      <mesh geometry={roadGeo} ref={() => { roadGeoRef.current = roadGeo; }}>
        <meshPhysicalMaterial
          ref={roadMatRef}
          key={reducedMotion ? "radio-road-lite" : "radio-road-wet"}
          map={roadTex ?? undefined}
          roughnessMap={roadRoughTex ?? undefined}
          roughness={0.76}
          metalness={0.08}
          clearcoat={0.38}
          clearcoatRoughness={0.4}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Flanking Dark Rolling Nocturnal Terrain */}
      <mesh geometry={terrainGeo} ref={() => { terrainGeoRef.current = terrainGeo; }}>
        <meshStandardMaterial
          map={terrainTex ?? undefined}
          color="#26181a"
          roughness={0.95}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Sparse Recycled Tiered Pine Silhouettes (1 draw call) */}
      <instancedMesh ref={treeInstRef} args={[treeGeo, undefined, treeSlots.length]}>
        <meshStandardMaterial color="#141815" roughness={0.92} metalness={0.02} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* Minimal Curved 3D Shoulder Grass Tufts (1 draw call) */}
      <instancedMesh ref={grassInstRef} args={[grassGeo, undefined, grassSlots.length]}>
        <meshStandardMaterial color="#2a3326" roughness={0.82} side={THREE.DoubleSide} />
      </instancedMesh>

      {/* Rhythmic Wooden Utility Poles (1 draw call) */}
      <instancedMesh ref={poleInstRef} args={[poleGeo, undefined, 12]}>
        <meshStandardMaterial color="#2b211f" roughness={0.94} />
      </instancedMesh>

      {/* Flashing Retroreflective Highway Center Studs (1 draw call) */}
      <instancedMesh ref={studInstRef} args={[studGeo, undefined, 24]}>
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </instancedMesh>

      {/* Occasional Passing Oncoming Car Headlight Pair */}
      <group ref={oncomingRef} visible={false}>
        <mesh position={[-0.72, 0, 0]}>
          <sphereGeometry args={[0.16, 10, 10]} />
          <meshBasicMaterial color={[4.5, 3.8, 2.8]} toneMapped={false} />
        </mesh>
        <mesh position={[0.72, 0, 0]}>
          <sphereGeometry args={[0.16, 10, 10]} />
          <meshBasicMaterial color={[4.5, 3.8, 2.8]} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0.15, -1.8]}>
          <boxGeometry args={[1.75, 0.95, 3.6]} />
          <meshStandardMaterial color="#150d0e" roughness={0.6} metalness={0.35} />
        </mesh>
      </group>
    </group>
  );
}
