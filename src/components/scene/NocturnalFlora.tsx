"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { getRoadCenterX } from "./WetHighway";
import { useSnooty } from "@/context/SnootyContext";

function seeded(seed: number) {
  let s = seed % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Shared GPU wind uniforms driving organic night-breeze sway across 3D leaves, grass blades, and ferns.
 */
const WIND_UNIFORMS = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 1 },
};

function applyFoliageWind(material: THREE.MeshStandardMaterial, amplitude = 0.06, heightScale = 1.0) {
  if (material.userData.foliageWind) return;
  material.userData.foliageWind = true;
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const key = `snooty-3d-wind-${amplitude.toFixed(3)}-${heightScale.toFixed(2)}`;
  material.onBeforeCompile = function (shader, renderer) {
    prevCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, WIND_UNIFORMS, {
      uWindAmp: { value: amplitude },
      uWindH: { value: heightScale },
    });
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\nuniform float uWindAmp;\nuniform float uWindH;\n` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        {
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          #endif
          vec3 worldPos = (modelMatrix * wp).xyz;
          float swayMask = clamp(max(0.0, transformed.y) / max(0.001, uWindH), 0.0, 1.0);
          float gust = sin(uWindTime * 1.45 + worldPos.x * 0.42 + worldPos.z * 0.36)
                     + 0.45 * sin(uWindTime * 2.75 + worldPos.x * 1.15 - worldPos.z * 0.85);
          transformed.x += gust * uWindAmp * swayMask * swayMask * uWindStrength;
          transformed.z += cos(uWindTime * 1.15 + worldPos.z * 0.48) * uWindAmp * 0.55 * swayMask * swayMask * uWindStrength;
        }`
      );
  };
  material.customProgramCacheKey = function () {
    return `${prevKey.call(this)}|${key}`;
  };
  material.needsUpdate = true;
}

/* ==================== TRUE 3D VOLUMETRIC VEGETATION GEOMETRIES ==================== */

/**
 * 1. True 3D Sculpted Volumetric Foliage Bough Geometry:
 *    Multi-lobed organic noisy 3D mass (zero flat planes!) that forms dense tactile tree crowns & shrubs.
 */
function createOrganicBoughVolumeGeo(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 3);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = Math.sin(v.x * 3.2 + v.y * 2.6) * Math.cos(v.z * 3.0 - v.y * 2.1);
    const n2 = Math.sin(v.x * 6.4 - v.z * 5.8) * Math.cos(v.y * 6.1 + v.x * 4.0);
    const disp = 1.0 + n1 * 0.16 + n2 * 0.07;
    v.multiplyScalar(disp);
    v.y *= 0.78;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 2. True 3D Cupped Leaf Sprig Geometry (36 fine, organically curved V-creased 3D leaves on a bough):
 *    Fine natural leaf scale gives crisp realistic 3D leaf silhouettes against the Moon without chunky polygons.
 */
function create3DLeafSprigGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rand = seeded(771);
  let vOffset = 0;

  const leafCount = 36;
  for (let l = 0; l < leafCount; l++) {
    const phi = Math.acos(1 - (2 * (l + 0.5)) / leafCount);
    const theta = Math.PI * (1 + Math.sqrt(5)) * l + (rand() - 0.5) * 0.5;
    const dir = new THREE.Vector3(
      Math.sin(phi) * Math.cos(theta),
      Math.cos(phi) * 0.86,
      Math.sin(phi) * Math.sin(theta)
    ).normalize();

    const origin = dir.clone().multiplyScalar(0.24 + rand() * 0.52);
    const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, dir).normalize();
    const leafUp = new THREE.Vector3().crossVectors(dir, right).normalize();

    const len = 0.24 + rand() * 0.17;
    const wid = 0.095 + rand() * 0.055;
    const droop = 0.065 + rand() * 0.06;
    const cup = 0.028;

    const tone = 0.56 + rand() * 0.44;
    const warm = rand() > 0.8 ? 1.08 : 0.72;

    const pts: [number, number, number, number, number, number][] = [
      [0.0, 0.0, 0.0, 0.5, 0.0, 0.48],
      [0.36, -wid, cup - droop * 0.25, 0.0, 0.38, 0.78],
      [0.36, 0.0, -droop * 0.18, 0.5, 0.38, 0.88],
      [0.36, wid, cup - droop * 0.25, 1.0, 0.38, 0.74],
      [0.72, -wid * 0.72, cup * 0.8 - droop * 0.65, 0.12, 0.74, 0.92],
      [0.72, 0.0, -droop * 0.58, 0.5, 0.74, 1.02],
      [0.72, wid * 0.72, cup * 0.8 - droop * 0.65, 0.88, 0.74, 0.88],
      [1.0, 0.0, -droop * 1.15, 0.5, 1.0, 1.08],
    ];

    const p = new THREE.Vector3();
    for (const [a, ac, lf, u, v, sh] of pts) {
      p.copy(origin)
        .addScaledVector(dir, a * len)
        .addScaledVector(right, ac)
        .addScaledVector(leafUp, lf);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
      const g = Math.min(1, 0.38 * tone * sh);
      colors.push(Math.min(1, g * warm), g, Math.min(1, g * 0.7));
    }

    const tris = [
      0, 1, 2, 0, 2, 3,
      1, 4, 5, 1, 5, 2,
      2, 5, 6, 2, 6, 3,
      4, 7, 5, 5, 7, 6,
    ];
    for (const idx of tris) indices.push(vOffset + idx);
    vOffset += pts.length;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 3. True 3D Sculpted Conifer Pine Bough Whorl:
 *    High-segment drooping conifer bough skirts with 14 irregular feathered branch fingers.
 */
function create3DPineWhorlGeo(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1.0, 0.96, 36, 5, true);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const ang = Math.atan2(v.z, v.x);
    const radial = Math.hypot(v.x, v.z);
    const lobe =
      0.8 +
      0.16 * Math.cos(ang * 11.0 + v.y * 3.0) +
      0.11 * Math.sin(ang * 17.0 - v.y * 2.2) +
      0.06 * Math.cos(ang * 23.0);
    const droop = radial * radial * 0.34;
    pos.setXYZ(i, v.x * lobe, v.y - droop, v.z * lobe);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * 4. True 3D Curved V-Creased Meadow Grass Clump (7 curved 3D blades bending outward per clump):
 *    Grounded at y = 0, each blade bends gracefully in 3D with a central V-ridge crease & dark-to-lit vertex shading.
 */
function createCurved3DGrassClumpGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rand = seeded(515);
  let vOffset = 0;

  const blades = 7;
  const segs = 4;

  for (let b = 0; b < blades; b++) {
    const az = (b / blades) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const ox = Math.cos(az) * (0.04 + rand() * 0.14);
    const oz = Math.sin(az) * (0.04 + rand() * 0.14);
    const height = 0.62 + rand() * 0.58;
    const baseWidth = 0.042 + rand() * 0.026;
    const bend = 0.18 + rand() * 0.34;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const isWarmDry = rand() > 0.82;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const y = t * height * (1 - t * 0.12);
      const fwd = t * t * bend;
      const halfW = baseWidth * (1 - t * 0.92);
      const crease = halfW * 0.42;

      // Grounded root dark -> vibrant moonlit dew tip
      const rCol = isWarmDry ? 0.18 + t * 0.48 : 0.10 + t * 0.36;
      const gCol = isWarmDry ? 0.16 + t * 0.40 : 0.16 + t * 0.52;
      const bCol = isWarmDry ? 0.11 + t * 0.24 : 0.10 + t * 0.32;

      if (s === segs) {
        // Pointed tip vertex
        positions.push(ox + cosA * fwd, y, oz + sinA * fwd);
        colors.push(rCol * 1.12, gCol * 1.12, bCol * 1.12);
        uvs.push(0.5, 1.0);
      } else {
        // Left edge, central V-crease spine, right edge
        const lx = ox + cosA * fwd - sinA * halfW;
        const lz = oz + sinA * fwd + cosA * halfW;
        const cx = ox + cosA * (fwd + crease);
        const cz = oz + sinA * (fwd + crease);
        const rx = ox + cosA * fwd + sinA * halfW;
        const rz = oz + sinA * fwd - cosA * halfW;

        positions.push(lx, y, lz, cx, y, cz, rx, y, rz);
        colors.push(
          rCol * 0.88, gCol * 0.88, bCol * 0.88,
          rCol * 1.06, gCol * 1.06, bCol * 1.06,
          rCol * 0.82, gCol * 0.82, bCol * 0.82
        );
        uvs.push(0, t, 0.5, t, 1, t);
      }
    }

    for (let s = 0; s < segs; s++) {
      const r0 = vOffset + s * 3;
      if (s === segs - 1) {
        const tip = vOffset + segs * 3;
        indices.push(r0, r0 + 1, tip, r0 + 1, r0 + 2, tip);
      } else {
        const r1 = r0 + 3;
        indices.push(
          r0, r0 + 1, r1, r0 + 1, r1 + 1, r1,
          r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1
        );
      }
    }
    vOffset += segs * 3 + 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * 5. True 3D Sculpted Woodland Fern Rosette (8 arching 3D scalloped fronds radiating in a 3D bowl):
 *    Zero flat sticker planes — real curved 3D fern fronds with central V-rachis & serrated pinnae silhouette.
 */
function create3DFernRosetteGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rand = seeded(828);
  let vOffset = 0;

  const fronds = 8;
  const segs = 7;

  for (let f = 0; f < fronds; f++) {
    const az = (f / fronds) * Math.PI * 2 + (rand() - 0.5) * 0.35;
    const len = 0.65 + rand() * 0.38;
    const archH = 0.42 + rand() * 0.24;
    const maxW = 0.16 + rand() * 0.06;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const tint = 0.8 + rand() * 0.34;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const radial = t * len;
      // Graceful fern arch rising from center and curling outward/down at tip
      const y = Math.sin(t * Math.PI * 0.82) * archH + 0.04;
      // Scalloped zigzag fern leaflet envelope
      const env = Math.sin(t * Math.PI * 0.94);
      const serrate = s % 2 === 1 ? 1.18 : 0.78;
      const halfW = maxW * env * serrate;
      const dip = halfW * 0.28; // V-shaped 3D frond valley along the stem

      const r = (0.12 + t * 0.28) * tint;
      const g = (0.20 + t * 0.44) * tint;
      const b = (0.11 + t * 0.25) * tint;

      if (s === segs) {
        positions.push(cosA * radial, y, sinA * radial);
        colors.push(r * 1.15, g * 1.15, b * 1.15);
        uvs.push(0.5, 1);
      } else {
        const lx = cosA * radial - sinA * halfW;
        const lz = sinA * radial + cosA * halfW;
        const cx = cosA * radial;
        const cz = sinA * radial;
        const rx = cosA * radial + sinA * halfW;
        const rz = sinA * radial - cosA * halfW;

        positions.push(lx, y + dip, lz, cx, y - dip * 0.35, cz, rx, y + dip, rz);
        colors.push(
          r * 1.05, g * 1.05, b * 1.05,
          r * 0.72, g * 0.72, b * 0.72,
          r * 0.96, g * 0.96, b * 0.96
        );
        uvs.push(0, t, 0.5, t, 1, t);
      }
    }

    for (let s = 0; s < segs; s++) {
      const r0 = vOffset + s * 3;
      if (s === segs - 1) {
        const tip = vOffset + segs * 3;
        indices.push(r0, r0 + 1, tip, r0 + 1, r0 + 2, tip);
      } else {
        const r1 = r0 + 3;
        indices.push(
          r0, r0 + 1, r1, r0 + 1, r1 + 1, r1,
          r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1
        );
      }
    }
    vOffset += segs * 3 + 1;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/* ==================== HIGH-RES PROCEDURAL 3D SURFACE TEXTURES ==================== */

function useRealisticFloraTextures() {
  return useMemo(() => {
    if (typeof document === "undefined") {
      return {
        barkMap: null,
        barkBump: null,
        canopyMap: null,
        canopyBump: null,
        singleLeafMap: null,
        singleLeafBump: null,
        bladeMap: null,
        bladeBump: null,
        pineMap: null,
        pineBump: null,
        rockMap: null,
        rockBump: null,
      };
    }
    const rand = seeded(404);

    // 1. High-Contrast Fissured Bark Diffuse + Bump (512x512)
    const bc = document.createElement("canvas");
    bc.width = 512;
    bc.height = 512;
    const bg = bc.getContext("2d")!;
    bg.fillStyle = "#564940";
    bg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) {
      const shade = 52 + Math.floor(rand() * 56);
      bg.fillStyle = `rgb(${shade + 12}, ${shade + 2}, ${shade - 6})`;
      bg.fillRect(rand() * 512, rand() * 512, 6 + rand() * 18, 45 + rand() * 140);
    }
    for (let i = 0; i < 420; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const h = 35 + rand() * 130;
      bg.strokeStyle = rand() > 0.35 ? "rgba(18, 14, 11, 0.85)" : "rgba(134, 122, 110, 0.45)";
      bg.lineWidth = 1.5 + rand() * 4.0;
      bg.beginPath();
      bg.moveTo(x, y);
      bg.quadraticCurveTo(x + (rand() - 0.5) * 14, y + h * 0.5, x + (rand() - 0.5) * 8, y + h);
      bg.stroke();
    }
    for (let i = 0; i < 70; i++) {
      const mx = rand() * 512;
      const my = rand() * 512;
      const mr = 8 + rand() * 24;
      const grad = bg.createRadialGradient(mx, my, 1, mx, my, mr);
      grad.addColorStop(0, "rgba(74, 98, 72, 0.55)");
      grad.addColorStop(1, "rgba(74, 98, 72, 0)");
      bg.fillStyle = grad;
      bg.beginPath();
      bg.arc(mx, my, mr, 0, Math.PI * 2);
      bg.fill();
    }
    const barkMap = new THREE.CanvasTexture(bc);
    barkMap.wrapS = THREE.RepeatWrapping;
    barkMap.wrapT = THREE.RepeatWrapping;
    barkMap.repeat.set(2, 5);
    barkMap.anisotropy = 8;
    barkMap.colorSpace = THREE.SRGBColorSpace;

    const bbc = document.createElement("canvas");
    bbc.width = 512;
    bbc.height = 512;
    const bbg = bbc.getContext("2d")!;
    bbg.fillStyle = "#888888";
    bbg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 650; i++) {
      const v = rand() > 0.48 ? 220 : 28;
      bbg.fillStyle = `rgb(${v},${v},${v})`;
      bbg.fillRect(rand() * 512, rand() * 512, 2 + rand() * 6, 30 + rand() * 120);
    }
    const barkBump = new THREE.CanvasTexture(bbc);
    barkBump.wrapS = THREE.RepeatWrapping;
    barkBump.wrapT = THREE.RepeatWrapping;
    barkBump.repeat.set(2, 5);

    // 2. Seamless 512x512 Deep 3D Overlapping Leaf Canopy Diffuse + High-Relief Bump (wraps onto 3D volumetric boughs!)
    const cc = document.createElement("canvas");
    cc.width = 512;
    cc.height = 512;
    const cg = cc.getContext("2d")!;
    cg.fillStyle = "#162116";
    cg.fillRect(0, 0, 512, 512);

    const cbc = document.createElement("canvas");
    cbc.width = 512;
    cbc.height = 512;
    const cbg = cbc.getContext("2d")!;
    cbg.fillStyle = "#222222";
    cbg.fillRect(0, 0, 512, 512);

    // Tile-seamless dense overlapping sculpted leaves (dark cavity under-layer -> mid -> moonlit outer leaves)
    for (let i = 0; i < 680; i++) {
      const lx = rand() * 512;
      const ly = rand() * 512;
      const len = 24 + rand() * 34;
      const wid = len * (0.38 + rand() * 0.16);
      const rot = rand() * Math.PI * 2;
      const layer = i / 680;
      const gVal = Math.floor(34 + layer * 74 + rand() * 24);
      const rVal = Math.floor(gVal * (rand() > 0.82 ? 1.05 : 0.72));
      const bVal = Math.floor(gVal * 0.68);
      const bLum = Math.floor(60 + layer * 185);

      for (const ox of [-512, 0, 512]) {
        for (const oy of [-512, 0, 512]) {
          const px = lx + ox;
          const py = ly + oy;
          if (px < -45 || px > 557 || py < -45 || py > 557) continue;

          // Diffuse leaf
          cg.save();
          cg.translate(px, py);
          cg.rotate(rot);
          cg.fillStyle = `rgb(${rVal},${gVal},${bVal})`;
          cg.beginPath();
          cg.moveTo(-len * 0.5, 0);
          cg.bezierCurveTo(-len * 0.2, -wid, len * 0.2, -wid * 0.9, len * 0.54, 0);
          cg.bezierCurveTo(len * 0.2, wid * 0.9, -len * 0.2, wid, -len * 0.5, 0);
          cg.closePath();
          cg.fill();
          cg.strokeStyle = "rgba(8, 12, 8, 0.55)";
          cg.lineWidth = 1.2;
          cg.stroke();
          cg.strokeStyle = `rgba(${Math.min(255, rVal + 36)},${Math.min(255, gVal + 42)},${Math.min(255, bVal + 30)},0.45)`;
          cg.lineWidth = 1;
          cg.beginPath();
          cg.moveTo(-len * 0.42, 0);
          cg.lineTo(len * 0.42, 0);
          cg.stroke();
          cg.restore();

          // Matching high-relief bump leaf
          cbg.save();
          cbg.translate(px, py);
          cbg.rotate(rot);
          cbg.fillStyle = `rgb(${bLum},${bLum},${bLum})`;
          cbg.beginPath();
          cbg.moveTo(-len * 0.5, 0);
          cbg.bezierCurveTo(-len * 0.2, -wid, len * 0.2, -wid * 0.9, len * 0.54, 0);
          cbg.bezierCurveTo(len * 0.2, wid * 0.9, -len * 0.2, wid, -len * 0.5, 0);
          cbg.closePath();
          cbg.fill();
          cbg.restore();
        }
      }
    }

    const canopyMap = new THREE.CanvasTexture(cc);
    canopyMap.wrapS = THREE.RepeatWrapping;
    canopyMap.wrapT = THREE.RepeatWrapping;
    canopyMap.repeat.set(2, 2);
    canopyMap.anisotropy = 16;
    canopyMap.colorSpace = THREE.SRGBColorSpace;

    const canopyBump = new THREE.CanvasTexture(cbc);
    canopyBump.wrapS = THREE.RepeatWrapping;
    canopyBump.wrapT = THREE.RepeatWrapping;
    canopyBump.repeat.set(2, 2);
    canopyBump.anisotropy = 8;

    // 3. Seamless 512x512 Dense Evergreen Conifer Needle Diffuse + Bump (for 3D pine whorls!)
    const pc = document.createElement("canvas");
    pc.width = 512;
    pc.height = 512;
    const pg = pc.getContext("2d")!;
    pg.fillStyle = "#121d14";
    pg.fillRect(0, 0, 512, 512);

    const pbc = document.createElement("canvas");
    pbc.width = 512;
    pbc.height = 512;
    const pbg = pbc.getContext("2d")!;
    pbg.fillStyle = "#303030";
    pbg.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 3800; i++) {
      const nx = rand() * 512;
      const ny = rand() * 512;
      const nLen = 14 + rand() * 24;
      const ang = -Math.PI * 0.5 + (rand() - 0.5) * 1.4;
      const gVal = 36 + Math.floor(rand() * 72);
      const lum = 70 + Math.floor(rand() * 175);
      pg.strokeStyle = `rgb(${Math.floor(gVal * 0.66)},${gVal},${Math.floor(gVal * 0.72)})`;
      pg.lineWidth = 1.6 + rand() * 1.4;
      pg.beginPath();
      pg.moveTo(nx, ny);
      pg.lineTo(nx + Math.cos(ang) * nLen, ny + Math.sin(ang) * nLen);
      pg.stroke();

      pbg.strokeStyle = `rgb(${lum},${lum},${lum})`;
      pbg.lineWidth = 1.6;
      pbg.beginPath();
      pbg.moveTo(nx, ny);
      pbg.lineTo(nx + Math.cos(ang) * nLen, ny + Math.sin(ang) * nLen);
      pbg.stroke();
    }

    const pineMap = new THREE.CanvasTexture(pc);
    pineMap.wrapS = THREE.RepeatWrapping;
    pineMap.wrapT = THREE.RepeatWrapping;
    pineMap.repeat.set(3, 2);
    pineMap.anisotropy = 16;
    pineMap.colorSpace = THREE.SRGBColorSpace;

    const pineBump = new THREE.CanvasTexture(pbc);
    pineBump.wrapS = THREE.RepeatWrapping;
    pineBump.wrapT = THREE.RepeatWrapping;
    pineBump.repeat.set(3, 2);

    // 4. Weathered Mossy Woodland Rock Diffuse + Bump (512x512)
    const rc = document.createElement("canvas");
    rc.width = 512;
    rc.height = 512;
    const rg = rc.getContext("2d")!;
    rg.fillStyle = "#545853";
    rg.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 180; i++) {
      const rx = rand() * 512;
      const ry = rand() * 512;
      const rr = 14 + rand() * 56;
      const tone = 42 + Math.floor(rand() * 72);
      const grad = rg.createRadialGradient(rx, ry, 2, rx, ry, rr);
      grad.addColorStop(0, `rgba(${tone},${tone + 2},${tone},0.55)`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      rg.fillStyle = grad;
      rg.beginPath();
      rg.arc(rx, ry, rr, 0, Math.PI * 2);
      rg.fill();
    }
    for (let i = 0; i < 18000; i++) {
      const tone = rand() > 0.5 ? 110 + Math.floor(rand() * 60) : 24 + Math.floor(rand() * 35);
      rg.fillStyle = `rgba(${tone},${tone + 2},${tone},0.55)`;
      rg.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    rg.strokeStyle = "rgba(18, 20, 18, 0.72)";
    rg.lineWidth = 2;
    for (let i = 0; i < 24; i++) {
      let cx = rand() * 512;
      let cy = rand() * 512;
      rg.beginPath();
      rg.moveTo(cx, cy);
      for (let s = 0; s < 6; s++) {
        cx += (rand() - 0.5) * 44;
        cy += (rand() - 0.5) * 44;
        rg.lineTo(cx, cy);
      }
      rg.stroke();
    }
    for (let i = 0; i < 55; i++) {
      const mx = rand() * 512;
      const my = rand() * 512;
      const mr = 14 + rand() * 44;
      const grad = rg.createRadialGradient(mx, my, 2, mx, my, mr);
      grad.addColorStop(0, "rgba(62, 92, 56, 0.75)");
      grad.addColorStop(0.55, "rgba(44, 68, 42, 0.45)");
      grad.addColorStop(1, "rgba(44, 68, 42, 0)");
      rg.fillStyle = grad;
      rg.beginPath();
      rg.arc(mx, my, mr, 0, Math.PI * 2);
      rg.fill();
    }
    const rockMap = new THREE.CanvasTexture(rc);
    rockMap.wrapS = THREE.RepeatWrapping;
    rockMap.wrapT = THREE.RepeatWrapping;
    rockMap.anisotropy = 8;
    rockMap.colorSpace = THREE.SRGBColorSpace;

    const rockBump = new THREE.CanvasTexture(rc);
    rockBump.wrapS = THREE.RepeatWrapping;
    rockBump.wrapT = THREE.RepeatWrapping;

    // 5. Individual 3D Leaf Diffuse + Vein Bump Map (maps directly onto each 3D curved leaf's 0..1 UVs!)
    const slc = document.createElement("canvas");
    slc.width = 256;
    slc.height = 256;
    const slg = slc.getContext("2d")!;
    const slGrad = slg.createLinearGradient(0, 256, 0, 0);
    slGrad.addColorStop(0, "#5c7056");
    slGrad.addColorStop(0.5, "#8ea883");
    slGrad.addColorStop(1, "#c4dbb8");
    slg.fillStyle = slGrad;
    slg.fillRect(0, 0, 256, 256);

    // Subtle botanical leaf surface cellular mottling
    for (let i = 0; i < 420; i++) {
      const v = rand() > 0.5 ? 210 : 75;
      slg.fillStyle = `rgba(${v},${v + 12},${v - 8},0.14)`;
      slg.beginPath();
      slg.arc(rand() * 256, rand() * 256, 3 + rand() * 10, 0, Math.PI * 2);
      slg.fill();
    }

    const slbc = document.createElement("canvas");
    slbc.width = 256;
    slbc.height = 256;
    const slbg = slbc.getContext("2d")!;
    slbg.fillStyle = "#787878";
    slbg.fillRect(0, 0, 256, 256);

    // Crisp central midrib & branching lateral veins in BOTH diffuse & bump map!
    slg.strokeStyle = "rgba(220, 240, 208, 0.58)";
    slg.lineWidth = 4;
    slg.beginPath();
    slg.moveTo(128, 256);
    slg.lineTo(128, 8);
    slg.stroke();

    slbg.strokeStyle = "#f0f0f0";
    slbg.lineWidth = 5;
    slbg.beginPath();
    slbg.moveTo(128, 256);
    slbg.lineTo(128, 8);
    slbg.stroke();

    for (let vy = 228; vy >= 36; vy -= 28) {
      for (const side of [-1, 1]) {
        slg.strokeStyle = "rgba(210, 232, 198, 0.44)";
        slg.lineWidth = 2.2;
        slg.beginPath();
        slg.moveTo(128, vy);
        slg.quadraticCurveTo(128 + side * 62, vy - 18, 128 + side * 124, vy - 54);
        slg.stroke();

        slbg.strokeStyle = "#dcdcdc";
        slbg.lineWidth = 2.8;
        slbg.beginPath();
        slbg.moveTo(128, vy);
        slbg.quadraticCurveTo(128 + side * 62, vy - 18, 128 + side * 124, vy - 54);
        slbg.stroke();
      }
    }

    const singleLeafMap = new THREE.CanvasTexture(slc);
    singleLeafMap.colorSpace = THREE.SRGBColorSpace;
    singleLeafMap.anisotropy = 8;

    const singleLeafBump = new THREE.CanvasTexture(slbc);
    singleLeafBump.anisotropy = 8;

    // 6. Fibrous Grass Blade & Fern Frond Veined Texture + Bump Map (maps onto 3D grass/fern UVs!)
    const blc = document.createElement("canvas");
    blc.width = 128;
    blc.height = 256;
    const blg = blc.getContext("2d")!;
    const blGrad = blg.createLinearGradient(0, 256, 0, 0);
    blGrad.addColorStop(0, "#50644c");
    blGrad.addColorStop(0.55, "#8da884");
    blGrad.addColorStop(1, "#cce0be");
    blg.fillStyle = blGrad;
    blg.fillRect(0, 0, 128, 256);

    const blbc = document.createElement("canvas");
    blbc.width = 128;
    blbc.height = 256;
    const blbg = blbc.getContext("2d")!;
    blbg.fillStyle = "#7a7a7a";
    blbg.fillRect(0, 0, 128, 256);

    for (let x = 4; x < 128; x += 6) {
      const bright = x % 12 === 0;
      blg.fillStyle = bright ? "rgba(235,248,225,0.22)" : "rgba(18,28,16,0.24)";
      blg.fillRect(x, 0, 3, 256);
      blbg.fillStyle = bright ? "#d4d4d4" : "#424242";
      blbg.fillRect(x, 0, 3, 256);
    }
    // Central fibrous rib highlight
    blg.fillStyle = "rgba(240, 252, 232, 0.34)";
    blg.fillRect(61, 0, 6, 256);
    blbg.fillStyle = "#f2f2f2";
    blbg.fillRect(61, 0, 6, 256);

    const bladeMap = new THREE.CanvasTexture(blc);
    bladeMap.colorSpace = THREE.SRGBColorSpace;
    bladeMap.anisotropy = 8;

    const bladeBump = new THREE.CanvasTexture(blbc);
    bladeBump.anisotropy = 8;

    return {
      barkMap,
      barkBump,
      canopyMap,
      canopyBump,
      singleLeafMap,
      singleLeafBump,
      bladeMap,
      bladeBump,
      pineMap,
      pineBump,
      rockMap,
      rockBump,
    };
  }, []);
}

/**
 * Large, realistic volumetric deciduous tree with twisted fissured-bark limbs,
 * sculpted 3D foliage crown masses, and an outer halo of real 3D cupped individual leaves.
 */
function BushyDeciduousTree({
  position,
  scale = 1,
  seed,
  barkMat,
  canopyMat,
  leafSprigMat,
  boughGeo,
  leafSprigGeo,
  reducedMotion,
}: {
  position: [number, number, number];
  scale?: number;
  seed: number;
  barkMat: THREE.MeshStandardMaterial;
  canopyMat: THREE.MeshStandardMaterial;
  leafSprigMat: THREE.MeshStandardMaterial;
  boughGeo: THREE.BufferGeometry;
  leafSprigGeo: THREE.BufferGeometry;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const boughInstRef = useRef<THREE.InstancedMesh>(null);
  const sprigInstRef = useRef<THREE.InstancedMesh>(null);

  const { branches, boughs, sprigs } = useMemo(() => {
    const rand = seeded(seed);
    const bList: THREE.TubeGeometry[] = [];
    const boughList: { pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number]; color: THREE.Color }[] = [];
    const sprigList: { pos: [number, number, number]; rot: [number, number, number]; scale: number; color: THREE.Color }[] = [];

    const trunk = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3((rand() - 0.5) * 0.45, 2.2, (rand() - 0.5) * 0.35),
      new THREE.Vector3((rand() - 0.5) * 0.65, 4.6, (rand() - 0.5) * 0.45),
      new THREE.Vector3((rand() - 0.5) * 0.55, 6.9, (rand() - 0.5) * 0.4),
    ]);
    bList.push(new THREE.TubeGeometry(trunk, 16, 0.44, 12, false));

    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2 + (rand() - 0.5) * 0.4;
      const startY = 3.2 + rand() * 2.4;
      const reach = 2.0 + rand() * 1.9;
      const tipY = startY + 1.8 + rand() * 2.0;
      const tipX = Math.cos(ang) * reach;
      const tipZ = Math.sin(ang) * reach;

      const limb = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, startY, 0),
        new THREE.Vector3(tipX * 0.55, startY + 1.2 + rand() * 0.5, tipZ * 0.55),
        new THREE.Vector3(tipX, tipY, tipZ),
      ]);
      bList.push(new THREE.TubeGeometry(limb, 12, 0.17 + rand() * 0.08, 10, false));

      // Dialed-back sculptural foliage crown so Moon, god-rays & nocturnal skybox stay wide open
      for (let k = 0; k < 4; k++) {
        const u = 0.45 + rand() * 0.62;
        const cx = tipX * u + (rand() - 0.5) * 1.25;
        const cy = tipY - 0.25 + (rand() - 0.5) * 1.15;
        const cz = tipZ * u + (rand() - 0.5) * 1.25;
        const s = 0.72 + rand() * 0.56;
        const lit = 0.68 + (cy / 9.5) * 0.42;
        boughList.push({
          pos: [cx, cy, cz],
          rot: [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
          scale: [s * (0.88 + rand() * 0.22), s * (0.74 + rand() * 0.2), s * (0.88 + rand() * 0.22)],
          color: new THREE.Color().setRGB(lit * 0.84, lit * 0.96, lit * 0.8),
        });

        // 2 fine 3D leaf-sprig clusters enveloping each bough for realistic organic leaf silhouettes
        for (let sp = 0; sp < 2; sp++) {
          const sa = rand() * Math.PI * 2;
          const sr = s * (0.58 + rand() * 0.38);
          sprigList.push({
            pos: [cx + Math.cos(sa) * sr, cy + (rand() - 0.35) * s * 0.75, cz + Math.sin(sa) * sr],
            rot: [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
            scale: 0.92 + rand() * 0.52,
            color: new THREE.Color().setRGB(lit * 0.96, lit * 1.1, lit * 0.88),
          });
        }
      }
    }

    // Lush crown cap of volumetric 3D boughs + 3D cupped leaf sprigs (compact enough not to block skybox)
    for (let k = 0; k < 7; k++) {
      const cx = (rand() - 0.5) * 2.6;
      const cy = 6.4 + rand() * 1.8;
      const cz = (rand() - 0.5) * 2.6;
      const s = 0.9 + rand() * 0.65;
      boughList.push({
        pos: [cx, cy, cz],
        rot: [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
        scale: [s * 1.0, s * 0.8, s * 1.0],
        color: new THREE.Color().setRGB(0.95, 1.08, 0.92),
      });
      sprigList.push({
        pos: [cx + (rand() - 0.5) * 1.3, cy + 0.45, cz + (rand() - 0.5) * 1.3],
        rot: [rand() * Math.PI, rand() * Math.PI, rand() * Math.PI],
        scale: 1.0 + rand() * 0.5,
        color: new THREE.Color().setRGB(1.0, 1.14, 0.96),
      });
    }

    return { branches: bList, boughs: boughList, sprigs: sprigList };
  }, [seed]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (boughInstRef.current) {
      boughs.forEach((b, i) => {
        dummy.position.set(...b.pos);
        dummy.rotation.set(...b.rot);
        dummy.scale.set(...b.scale);
        dummy.updateMatrix();
        boughInstRef.current!.setMatrixAt(i, dummy.matrix);
        boughInstRef.current!.setColorAt(i, b.color);
      });
      boughInstRef.current.instanceMatrix.needsUpdate = true;
      if (boughInstRef.current.instanceColor) boughInstRef.current.instanceColor.needsUpdate = true;
    }
    if (sprigInstRef.current) {
      const step = reducedMotion ? 2 : 1;
      let count = 0;
      for (let i = 0; i < sprigs.length; i += step) {
        const sp = sprigs[i];
        dummy.position.set(...sp.pos);
        dummy.rotation.set(...sp.rot);
        dummy.scale.setScalar(sp.scale);
        dummy.updateMatrix();
        sprigInstRef.current.setMatrixAt(count, dummy.matrix);
        sprigInstRef.current.setColorAt(count, sp.color);
        count++;
      }
      sprigInstRef.current.count = count;
      sprigInstRef.current.instanceMatrix.needsUpdate = true;
      if (sprigInstRef.current.instanceColor) sprigInstRef.current.instanceColor.needsUpdate = true;
    }
  }, [boughs, sprigs, reducedMotion]);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.z = reducedMotion
        ? 0
        : Math.sin(state.clock.elapsedTime * 0.42 + seed) * 0.01;
    }
  });

  return (
    <group ref={groupRef} position={position} scale={scale}>
      {branches.map((geo, i) => (
        <mesh key={`b-${i}`} geometry={geo} material={barkMat} castShadow receiveShadow />
      ))}
      <instancedMesh
        ref={boughInstRef}
        args={[boughGeo, canopyMat, boughs.length]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        ref={sprigInstRef}
        args={[leafSprigGeo, leafSprigMat, sprigs.length]}
      />
    </group>
  );
}

/**
 * True 3D Layered Nocturnal Pine Tree using stacked sculpted 3D drooping pine bough whorls.
 */
function RealisticPineTree({
  position,
  scale = 1,
  seed,
  barkMat,
  pineMat,
  pineWhorlGeo,
}: {
  position: [number, number, number];
  scale?: number;
  seed: number;
  barkMat: THREE.MeshStandardMaterial;
  pineMat: THREE.MeshStandardMaterial;
  pineWhorlGeo: THREE.BufferGeometry;
}) {
  const whorls = useMemo(() => {
    const rand = seeded(seed);
    const list: { pos: [number, number, number]; rot: [number, number, number]; scale: [number, number, number] }[] = [];
    const layers = 11;
    for (let i = 0; i < layers; i++) {
      const f = i / (layers - 1);
      const y = 2.6 + f * 8.6;
      const rad = (2.85 - f * 2.25) * (0.9 + rand() * 0.2);
      const h = (1.65 - f * 0.72) * (0.9 + rand() * 0.2);
      list.push({
        pos: [(rand() - 0.5) * 0.14, y, (rand() - 0.5) * 0.14],
        rot: [(rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08],
        scale: [rad, h, rad],
      });
    }
    return list;
  }, [seed]);

  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 5.8, 0]} material={barkMat} castShadow>
        <cylinderGeometry args={[0.12, 0.34, 11.6, 12]} />
      </mesh>
      {whorls.map((w, i) => (
        <mesh
          key={i}
          position={w.pos}
          rotation={w.rot}
          scale={w.scale}
          geometry={pineWhorlGeo}
          material={pineMat}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}

/**
 * Weathered wooden utility pole positioned on the left roadside embankment.
 */
function UtilityPole({ barkMat }: { barkMat: THREE.MeshStandardMaterial }) {
  const poleZ = -11.5;
  const poleX = getRoadCenterX(poleZ) - 5.35;

  const wireGeos = useMemo(() => {
    const wires: THREE.TubeGeometry[] = [];
    const offsets = [
      { ax: -0.9, ay: 6.7 },
      { ax: 0.9, ay: 6.7 },
      { ax: 0.68, ay: 5.7 },
    ];
    offsets.forEach(({ ax, ay }) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(poleX + ax, ay, poleZ),
        new THREE.Vector3(poleX + ax - 6.5, ay - 0.8, poleZ - 14),
        new THREE.Vector3(poleX + ax - 13, ay + 0.1, poleZ - 28),
      ]);
      wires.push(new THREE.TubeGeometry(curve, 18, 0.02, 5, false));
    });
    return wires;
  }, [poleX, poleZ]);

  return (
    <group>
      <group position={[poleX, 0, poleZ]} rotation={[0, 0.22, -0.02]}>
        <mesh position={[0, 3.7, 0]} material={barkMat} castShadow>
          <cylinderGeometry args={[0.11, 0.18, 7.4, 10]} />
        </mesh>
        <mesh position={[0, 6.7, 0]} material={barkMat}>
          <boxGeometry args={[2.1, 0.11, 0.11]} />
        </mesh>
        <mesh position={[0.16, 5.7, 0]} material={barkMat}>
          <boxGeometry args={[1.7, 0.1, 0.1]} />
        </mesh>
        {[-0.9, 0.9].map((x, i) => (
          <mesh key={i} position={[x, 6.82, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 0.12, 8]} />
            <meshStandardMaterial color="#586164" roughness={0.3} />
          </mesh>
        ))}
      </group>

      {wireGeos.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshBasicMaterial color="#181515" />
        </mesh>
      ))}
    </group>
  );
}

/**
 * 100% True 3D Volumetric Roadside Vegetation:
 * - Instanced curved V-creased 7-blade 3D grass clumps (thousands of real arching blades, zero flat planes)
 * - Instanced 3D arching woodland fern rosettes (sculpted 8-frond bowls)
 * - Sculpted multi-lobed 3D leafy bushes & bramble shrubs
 * - Weathered mossy granite rocks around the MERCH stump glade
 */
function DenseRoadsideVegetation({
  canopyMat,
  leafSprigMat,
  grass3DMat,
  fern3DMat,
  rockMat,
  grassClumpGeo,
  fernRosetteGeo,
  leafSprigGeo,
  boughGeo,
  reducedMotion,
}: {
  canopyMat: THREE.MeshStandardMaterial;
  leafSprigMat: THREE.MeshStandardMaterial;
  grass3DMat: THREE.MeshStandardMaterial;
  fern3DMat: THREE.MeshStandardMaterial;
  rockMat: THREE.MeshStandardMaterial;
  grassClumpGeo: THREE.BufferGeometry;
  fernRosetteGeo: THREE.BufferGeometry;
  leafSprigGeo: THREE.BufferGeometry;
  boughGeo: THREE.BufferGeometry;
  reducedMotion: boolean;
}) {
  const grassInstRef = useRef<THREE.InstancedMesh>(null);
  const fernInstRef = useRef<THREE.InstancedMesh>(null);
  const bushInstRef = useRef<THREE.InstancedMesh>(null);
  const shrubLeafInstRef = useRef<THREE.InstancedMesh>(null);

  const { grassClumps, fernClumps, bushLobes, shrubLeaves, rocks } = useMemo(() => {
    const rand = seeded(909);
    type Clump = {
      x: number;
      y: number;
      z: number;
      rotY: number;
      tiltX: number;
      sx: number;
      sy: number;
      sz: number;
      color: THREE.Color;
    };
    const gData: Clump[] = [];
    const fData: Clump[] = [];
    const bData: Clump[] = [];
    const slData: Clump[] = [];

    // 1. Dense 3D curved grass clumps along both highway shoulders & flanking fields
    for (let i = 0; i < 1200; i++) {
      const side = rand() > 0.42 ? -1 : 1;
      const z = 14 - Math.pow(rand(), 1.2) * 60;
      const roadX = getRoadCenterX(z);
      const shoulderDist = 4.5 + Math.pow(rand(), 1.15) * 14.5;
      const x = roadX + side * shoulderDist;
      const nearEdge = shoulderDist < 6.4;
      const sy = (nearEdge ? 0.52 : 0.74) + rand() * 0.95;
      const sxz = 0.85 + rand() * 0.95;

      const col = new THREE.Color().setRGB(
        nearEdge ? 0.88 + rand() * 0.22 : 0.66 + rand() * 0.26,
        nearEdge ? 0.96 + rand() * 0.18 : 0.78 + rand() * 0.24,
        nearEdge ? 0.82 + rand() * 0.18 : 0.62 + rand() * 0.22
      );

      gData.push({
        x,
        y: -0.02,
        z,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.22,
        sx: sxz,
        sy,
        sz: sxz,
        color: col,
      });
    }

    // 2. Wild field 3D grass clumps around the MERCH mossy tree stump
    for (let i = 0; i < 480; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 2.5 + Math.pow(rand(), 0.75) * 13.5;
      const x = 18 + Math.cos(ang) * dist;
      const z = -6 + Math.sin(ang) * dist;
      if (Math.abs(x - getRoadCenterX(z)) < 4.7) continue;
      const nearStump = dist < 5.6;
      const sy = 0.48 + rand() * 0.9;
      const sxz = 0.82 + rand() * 0.9;
      const col = new THREE.Color().setRGB(
        nearStump ? 0.82 + rand() * 0.2 : 0.66 + rand() * 0.22,
        nearStump ? 0.92 + rand() * 0.2 : 0.76 + rand() * 0.22,
        nearStump ? 0.76 + rand() * 0.18 : 0.62 + rand() * 0.18
      );
      gData.push({
        x,
        y: -0.02,
        z,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.2,
        sx: sxz,
        sy,
        sz: sxz,
        color: col,
      });
    }

    // 3. Sculpted 3D arching woodland fern rosettes along highway verges & stump clearing
    for (let i = 0; i < 190; i++) {
      const side = rand() > 0.4 ? -1 : 1;
      const z = 12 - Math.pow(rand(), 1.15) * 50;
      const roadX = getRoadCenterX(z);
      const shoulderDist = 4.95 + Math.pow(rand(), 1.05) * 11.5;
      const x = roadX + side * shoulderDist;
      const s = 0.72 + rand() * 0.95;
      const col = new THREE.Color().setRGB(
        0.74 + rand() * 0.26,
        0.88 + rand() * 0.22,
        0.70 + rand() * 0.22
      );
      fData.push({
        x,
        y: -0.03,
        z,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.14,
        sx: s * (0.9 + rand() * 0.25),
        sy: s * (0.85 + rand() * 0.35),
        sz: s * (0.9 + rand() * 0.25),
        color: col,
      });
    }
    for (let i = 0; i < 75; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 3.1 + rand() * 10.2;
      const x = 18 + Math.cos(ang) * dist;
      const z = -6 + Math.sin(ang) * dist;
      if (Math.abs(x - getRoadCenterX(z)) < 5.0) continue;
      if (z > -2.4 && Math.abs(x - 18) < 3.4) continue;
      const s = 0.68 + rand() * 0.92;
      const col = new THREE.Color().setRGB(
        0.74 + rand() * 0.24,
        0.88 + rand() * 0.22,
        0.70 + rand() * 0.2
      );
      fData.push({
        x,
        y: -0.03,
        z,
        rotY: rand() * Math.PI * 2,
        tiltX: (rand() - 0.5) * 0.14,
        sx: s,
        sy: s * (0.85 + rand() * 0.3),
        sz: s,
        color: col,
      });
    }

    // 4. Leafy 3D woodland shrubs: soft mossy core wrapped in dense clusters of real 3D leaves
    const addBushCluster = (cx: number, cz: number, baseScale: number) => {
      const lobes = 2 + Math.floor(rand() * 2);
      for (let l = 0; l < lobes; l++) {
        const a = (l / lobes) * Math.PI * 2 + rand() * 0.8;
        const off = l === 0 ? 0 : baseScale * (0.35 + rand() * 0.35);
        const ls = baseScale * (l === 0 ? 0.72 : 0.48 + rand() * 0.25);
        const bx = cx + Math.cos(a) * off;
        const bz = cz + Math.sin(a) * off;
        const shade = 0.56 + rand() * 0.32;
        // Soft inner shadowed foliage core
        bData.push({
          x: bx,
          y: ls * 0.42,
          z: bz,
          rotY: rand() * Math.PI * 2,
          tiltX: (rand() - 0.5) * 0.25,
          sx: ls,
          sy: ls * 0.72,
          sz: ls,
          color: new THREE.Color().setRGB(shade * 0.82, shade, shade * 0.78),
        });
        // 4 dense 3D leaf-sprig clusters enveloping the bush so it reads as leafy foliage, not rocks!
        for (let sp = 0; sp < 4; sp++) {
          const sa = (sp / 4) * Math.PI * 2 + rand() * 0.7;
          const sr = ls * (0.45 + rand() * 0.55);
          const sScale = baseScale * (0.85 + rand() * 0.55);
          slData.push({
            x: bx + Math.cos(sa) * sr,
            y: ls * (0.48 + rand() * 0.52),
            z: bz + Math.sin(sa) * sr,
            rotY: rand() * Math.PI * 2,
            tiltX: (rand() - 0.5) * 0.55,
            sx: sScale,
            sy: sScale,
            sz: sScale,
            color: new THREE.Color().setRGB(shade * 1.15, shade * 1.32, shade * 1.05),
          });
        }
      }
    };

    for (let i = 0; i < 42; i++) {
      const side = i % 3 === 0 ? 1 : -1;
      const z = 10 - rand() * 48;
      const x = getRoadCenterX(z) + side * (5.6 + rand() * 11.2);
      addBushCluster(x, z, 0.72 + rand() * 0.95);
    }
    for (let i = 0; i < 18; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 3.8 + rand() * 10.2;
      const x = 18 + Math.cos(ang) * dist;
      const z = -6 + Math.sin(ang) * dist;
      if (Math.abs(x - getRoadCenterX(z)) < 5.3) continue;
      if (z > -2.5 && Math.abs(x - 18) < 3.6) continue;
      addBushCluster(x, z, 0.65 + rand() * 0.85);
    }

    // 5. Scattered textured mossy woodland rocks around the stump clearing
    const rList: { pos: [number, number, number]; scale: [number, number, number]; rot: [number, number, number] }[] = [];
    for (let i = 0; i < 16; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 3.2 + rand() * 7.2;
      const x = 18 + Math.cos(ang) * dist;
      const z = -6 + Math.sin(ang) * dist;
      if (Math.abs(x - getRoadCenterX(z)) < 5.0) continue;
      const s = 0.25 + rand() * 0.48;
      rList.push({
        pos: [x, s * 0.34, z],
        scale: [s * 1.45, s * 0.68, s * 1.18],
        rot: [rand() * 2, rand() * 2, rand() * 2],
      });
    }

    return { grassClumps: gData, fernClumps: fData, bushLobes: bData, shrubLeaves: slData, rocks: rList };
  }, []);

  useEffect(() => {
    const populate = (
      inst: THREE.InstancedMesh | null,
      items: typeof grassClumps,
      liteStride: number
    ) => {
      if (!inst) return;
      const dummy = new THREE.Object3D();
      const step = reducedMotion ? liteStride : 1;
      let written = 0;
      for (let i = 0; i < items.length; i += step) {
        const b = items[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(b.tiltX, b.rotY, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        inst.setMatrixAt(written, dummy.matrix);
        inst.setColorAt(written, b.color);
        written++;
      }
      inst.count = written;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    };

    populate(grassInstRef.current, grassClumps, 3);
    populate(fernInstRef.current, fernClumps, 2);
    populate(bushInstRef.current, bushLobes, 2);
    populate(shrubLeafInstRef.current, shrubLeaves, 2);
  }, [grassClumps, fernClumps, bushLobes, shrubLeaves, reducedMotion]);

  return (
    <group>
      {/* True 3D curved V-creased meadow grass clumps */}
      <instancedMesh
        ref={grassInstRef}
        args={[grassClumpGeo, grass3DMat, grassClumps.length]}
        receiveShadow
      />

      {/* True 3D arching woodland fern rosettes */}
      <instancedMesh
        ref={fernInstRef}
        args={[fernRosetteGeo, fern3DMat, fernClumps.length]}
        receiveShadow
        castShadow
      />

      {/* True 3D volumetric woodland bushes & enveloping 3D leafy shrub clusters */}
      <instancedMesh
        ref={bushInstRef}
        args={[boughGeo, canopyMat, bushLobes.length]}
        receiveShadow
        castShadow
      />
      <instancedMesh
        ref={shrubLeafInstRef}
        args={[leafSprigGeo, leafSprigMat, shrubLeaves.length]}
      />

      {/* Mossy woodland granite rocks */}
      {rocks.map((rk, i) => (
        <mesh
          key={`rk-${i}`}
          position={rk.pos}
          scale={rk.scale}
          rotation={rk.rot}
          material={rockMat}
          receiveShadow
          castShadow
        >
          <icosahedronGeometry args={[1, 2]} />
        </mesh>
      ))}
    </group>
  );
}

export function NocturnalFlora() {
  const { reducedMotion } = useSnooty();
  const {
    barkMap,
    barkBump,
    canopyMap,
    canopyBump,
    singleLeafMap,
    singleLeafBump,
    bladeMap,
    bladeBump,
    pineMap,
    pineBump,
    rockMap,
    rockBump,
  } = useRealisticFloraTextures();

  const { boughGeo, leafSprigGeo, pineWhorlGeo, grassClumpGeo, fernRosetteGeo } = useMemo(() => {
    return {
      boughGeo: createOrganicBoughVolumeGeo(),
      leafSprigGeo: create3DLeafSprigGeo(),
      pineWhorlGeo: create3DPineWhorlGeo(),
      grassClumpGeo: createCurved3DGrassClumpGeo(),
      fernRosetteGeo: create3DFernRosetteGeo(),
    };
  }, []);

  const { barkMat, canopyMat, leafSprigMat, pineMat, grass3DMat, fern3DMat, rockMat } = useMemo(() => {
    const bMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: barkMap ?? undefined,
      bumpMap: barkBump ?? undefined,
      bumpScale: 0.28,
      roughness: 0.92,
      metalness: 0.03,
    });
    const cMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: canopyMap ?? undefined,
      bumpMap: canopyBump ?? undefined,
      bumpScale: 0.34,
      roughness: 0.62,
      metalness: 0.04,
      clearcoat: 0.28,
      clearcoatRoughness: 0.45,
    });
    const lsMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      vertexColors: true,
      map: singleLeafMap ?? undefined,
      bumpMap: singleLeafBump ?? undefined,
      bumpScale: 0.14,
      side: THREE.DoubleSide,
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.42,
      clearcoatRoughness: 0.36,
    });
    applyFoliageWind(lsMat, 0.05, 1.2);

    const pMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      map: pineMap ?? undefined,
      bumpMap: pineBump ?? undefined,
      bumpScale: 0.3,
      side: THREE.DoubleSide,
      roughness: 0.66,
      metalness: 0.04,
      clearcoat: 0.22,
      clearcoatRoughness: 0.5,
    });

    const gMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      vertexColors: true,
      map: bladeMap ?? undefined,
      bumpMap: bladeBump ?? undefined,
      bumpScale: 0.12,
      side: THREE.DoubleSide,
      roughness: 0.46,
      metalness: 0.05,
      clearcoat: 0.38,
      clearcoatRoughness: 0.38,
    });
    applyFoliageWind(gMat, 0.095, 1.15);

    const fMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      vertexColors: true,
      map: bladeMap ?? undefined,
      bumpMap: bladeBump ?? undefined,
      bumpScale: 0.14,
      side: THREE.DoubleSide,
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.36,
      clearcoatRoughness: 0.4,
    });
    applyFoliageWind(fMat, 0.065, 0.75);

    const rMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      map: rockMap ?? undefined,
      bumpMap: rockBump ?? undefined,
      bumpScale: 0.22,
      roughness: 0.9,
      metalness: 0.05,
    });

    return {
      barkMat: bMat,
      canopyMat: cMat,
      leafSprigMat: lsMat,
      pineMat: pMat,
      grass3DMat: gMat,
      fern3DMat: fMat,
      rockMat: rMat,
    };
  }, [
    barkMap,
    barkBump,
    canopyMap,
    canopyBump,
    singleLeafMap,
    singleLeafBump,
    bladeMap,
    bladeBump,
    pineMap,
    pineBump,
    rockMap,
    rockBump,
  ]);

  useFrame((state) => {
    WIND_UNIFORMS.uWindTime.value = state.clock.elapsedTime;
    WIND_UNIFORMS.uWindStrength.value = reducedMotion ? 0 : 1;
  });

  return (
    <group>
      {/* Volumetric 3D deciduous hero trees framing wide left & right highway (wide open skybox & Moon!) */}
      <BushyDeciduousTree position={[-11.6, 0, -5.5]} scale={1.24} seed={101} barkMat={barkMat} canopyMat={canopyMat} leafSprigMat={leafSprigMat} boughGeo={boughGeo} leafSprigGeo={leafSprigGeo} reducedMotion={reducedMotion} />
      <BushyDeciduousTree position={[11.8, 0, -6.0]} scale={1.26} seed={317} barkMat={barkMat} canopyMat={canopyMat} leafSprigMat={leafSprigMat} boughGeo={boughGeo} leafSprigGeo={leafSprigGeo} reducedMotion={reducedMotion} />
      <BushyDeciduousTree position={[-13.0, 0, -23]} scale={1.42} seed={209} barkMat={barkMat} canopyMat={canopyMat} leafSprigMat={leafSprigMat} boughGeo={boughGeo} leafSprigGeo={leafSprigGeo} reducedMotion={reducedMotion} />
      <BushyDeciduousTree position={[14.2, 0, -25]} scale={1.45} seed={421} barkMat={barkMat} canopyMat={canopyMat} leafSprigMat={leafSprigMat} boughGeo={boughGeo} leafSprigGeo={leafSprigGeo} reducedMotion={reducedMotion} />

      {/* Sculpted 3D layered pine trees tucked cleanly behind both shoulders */}
      <RealisticPineTree position={[-9.8, 0, -15.5]} scale={1.2} seed={511} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />
      <RealisticPineTree position={[11.4, 0, -16.5]} scale={1.26} seed={619} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />
      <RealisticPineTree position={[-8.8, 0, -35]} scale={1.38} seed={733} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />
      <RealisticPineTree position={[16.8, 0, -37]} scale={1.42} seed={829} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />

      {/* Framing trees behind the MERCH mossy tree stump glade */}
      <BushyDeciduousTree position={[24.5, 0, -10.5]} scale={1.35} seed={911} barkMat={barkMat} canopyMat={canopyMat} leafSprigMat={leafSprigMat} boughGeo={boughGeo} leafSprigGeo={leafSprigGeo} reducedMotion={reducedMotion} />
      <RealisticPineTree position={[13.2, 0, -13.5]} scale={1.25} seed={947} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />
      <RealisticPineTree position={[21.5, 0, -16.5]} scale={1.35} seed={983} barkMat={barkMat} pineMat={pineMat} pineWhorlGeo={pineWhorlGeo} />

      <UtilityPole barkMat={barkMat} />
      <DenseRoadsideVegetation
        canopyMat={canopyMat}
        leafSprigMat={leafSprigMat}
        grass3DMat={grass3DMat}
        fern3DMat={fern3DMat}
        rockMat={rockMat}
        grassClumpGeo={grassClumpGeo}
        fernRosetteGeo={fernRosetteGeo}
        leafSprigGeo={leafSprigGeo}
        boughGeo={boughGeo}
        reducedMotion={reducedMotion}
      />
    </group>
  );
}
