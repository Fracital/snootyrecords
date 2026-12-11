"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import { createCobwebTexture, Spider3D } from "./ContemplateWebs";

const VINYL_MODEL_URL = "/models/vinyl_record.glb";
const STUMP_MODEL_URL = "/models/tree_stump_with_moss.glb";

useGLTF.preload(VINYL_MODEL_URL);
useGLTF.preload(STUMP_MODEL_URL);

function createBackCoverTexture(
  catId: string,
  title: string,
  artist: string,
  tracklist: { num: string; title: string; duration?: string }[]
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 2048;
  c.height = 2048;
  const g = c.getContext("2d")!;
  g.scale(4, 4);

  g.fillStyle = "#110e0d";
  g.fillRect(0, 0, 512, 512);

  g.strokeStyle = "rgba(255,255,255,0.14)";
  g.lineWidth = 2;
  g.strokeRect(24, 24, 464, 464);

  g.fillStyle = "rgba(216,202,194,0.78)";
  g.font = "15px monospace";
  g.fillText(catId, 44, 62);
  g.textAlign = "right";
  g.fillText("SNOOTY RECORDS", 468, 62);

  g.textAlign = "left";
  g.fillStyle = "#f2eae2";
  g.font = "34px Georgia, serif";
  g.fillText(title, 44, 126);

  g.fillStyle = "rgba(204,182,174,0.86)";
  g.font = "italic 19px Georgia, serif";
  g.fillText(artist, 44, 158);

  g.font = "22px Georgia, serif";
  tracklist.forEach((t, i) => {
    const y = 224 + i * 48;
    g.fillStyle = "rgba(186,174,166,0.78)";
    g.fillText(t.num, 44, y);
    g.fillStyle = "#f6efe8";
    g.fillText(t.title, 84, y);
    if (t.duration) {
      g.textAlign = "right";
      g.fillStyle = "rgba(186,174,166,0.78)";
      g.fillText(t.duration, 468, y);
      g.textAlign = "left";
    }
  });

  g.fillStyle = "rgba(166,156,150,0.72)";
  g.font = "13px monospace";
  g.fillText("SNOOTY RECORDS  //  ALL RIGHTS RESERVED", 44, 456);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  return tex;
}

/**
 * Builds a physically grounded nocturnal ambient PMREM environment map (smooth misty sky & wet-road
 * bounce with NO point/orb lights in front of the viewer, so the moon behind the vinyl never reflects
 * as a circular orb on the camera-facing side).
 */
function createVinylEnvMap(gl: THREE.WebGLRenderer): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d")!;

  // Smooth horizontal atmospheric gradient — bright misty moonlight zenith, muted nocturnal horizon,
  // soft diffuse wet-asphalt bounce below (zero circular orb hotspots)
  const sky = g.createLinearGradient(0, 0, 0, 256);
  sky.addColorStop(0.0, "#686266");
  sky.addColorStop(0.22, "#3c373b");
  sky.addColorStop(0.48, "#181619");
  sky.addColorStop(0.68, "#2a2528");
  sky.addColorStop(1.0, "#0b0a0c");
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 256);

  // Subtle horizontal mist bands for silky linear groove sheen without any round moon-like reflection
  const upperBand = g.createLinearGradient(0, 24, 0, 88);
  upperBand.addColorStop(0, "rgba(235, 224, 216, 0)");
  upperBand.addColorStop(0.5, "rgba(235, 224, 216, 0.24)");
  upperBand.addColorStop(1, "rgba(235, 224, 216, 0)");
  g.fillStyle = upperBand;
  g.fillRect(0, 24, 512, 64);

  const lowerBounce = g.createLinearGradient(0, 152, 0, 210);
  lowerBounce.addColorStop(0, "rgba(195, 178, 170, 0)");
  lowerBounce.addColorStop(0.5, "rgba(195, 178, 170, 0.16)");
  lowerBounce.addColorStop(1, "rgba(195, 178, 170, 0)");
  g.fillStyle = lowerBounce;
  g.fillRect(0, 152, 512, 58);

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(gl);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(equirect);
  equirect.dispose();
  pmrem.dispose();
  return rt.texture;
}

/**
 * Generates high-detail 1024x1024 concentric vinyl groove diffuse, roughness, and bump maps
 * with realistic radial bow-tie vinyl sheen, track gap dead-wax bands, and glossy clearcoat contrast.
 */
function createVinylMaps(waxColor: string) {
  if (typeof document === "undefined") {
    return { map: null, bumpMap: null, roughnessMap: null };
  }
  const size = 1024;
  const cx = size * 0.5;
  const cy = size * 0.5;

  // 1. Diffuse map: rich glossy vinyl wax + distinct concentric micro-grooves + classic bow-tie specular glint
  const dc = document.createElement("canvas");
  dc.width = size;
  dc.height = size;
  const dg = dc.getContext("2d")!;
  dg.fillStyle = waxColor;
  dg.fillRect(0, 0, size, size);

  // Realistic anisotropic vinyl bow-tie light reflection streaks (opposite wedges across the disc)
  const sheen = dg.createConicGradient(0.45, cx, cy);
  sheen.addColorStop(0.0, "rgba(255,255,255,0.02)");
  sheen.addColorStop(0.08, "rgba(255,248,242,0.16)");
  sheen.addColorStop(0.13, "rgba(255,252,248,0.44)");
  sheen.addColorStop(0.18, "rgba(255,248,242,0.16)");
  sheen.addColorStop(0.26, "rgba(255,255,255,0.02)");
  sheen.addColorStop(0.50, "rgba(255,255,255,0.02)");
  sheen.addColorStop(0.58, "rgba(255,248,242,0.16)");
  sheen.addColorStop(0.63, "rgba(255,252,248,0.42)");
  sheen.addColorStop(0.68, "rgba(255,248,242,0.16)");
  sheen.addColorStop(0.76, "rgba(255,255,255,0.02)");
  sheen.addColorStop(1.0, "rgba(255,255,255,0.02)");
  dg.fillStyle = sheen;
  dg.fillRect(0, 0, size, size);

  // Subtle rim edge highlight
  const rimGrad = dg.createRadialGradient(cx, cy, 455, cx, cy, 508);
  rimGrad.addColorStop(0, "rgba(255,255,255,0)");
  rimGrad.addColorStop(0.75, "rgba(255,248,244,0.22)");
  rimGrad.addColorStop(1, "rgba(255,255,255,0.05)");
  dg.fillStyle = rimGrad;
  dg.fillRect(0, 0, size, size);

  // Crisp concentric audio grooves + slick mirror-like track-gap dead-wax rings
  const trackGaps = [258, 338, 412];
  for (let r = 172; r < 498; r += 2.2) {
    const isGap = trackGaps.some((g) => Math.abs(r - g) < 5);
    const isRunOut = r < 204;
    if (isGap || isRunOut) {
      dg.strokeStyle = "rgba(255,250,245,0.24)";
      dg.lineWidth = 1.8;
    } else {
      const wave = Math.sin(r * 1.65);
      dg.strokeStyle = wave > 0.25 ? "rgba(255,250,246,0.22)" : "rgba(0,0,0,0.52)";
      dg.lineWidth = 1.15;
    }
    dg.beginPath();
    dg.arc(cx, cy, r, 0, Math.PI * 2);
    dg.stroke();
  }

  const map = new THREE.CanvasTexture(dc);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 16;

  // 2. High-contrast concentric groove bump map so specular light sparkles across the ridges
  const bc = document.createElement("canvas");
  bc.width = 512;
  bc.height = 512;
  const bg = bc.getContext("2d")!;
  bg.fillStyle = "#808080";
  bg.fillRect(0, 0, 512, 512);
  for (let r = 86; r < 248; r += 1.8) {
    const v = Math.floor(128 + Math.sin(r * 2.9) * 120);
    bg.strokeStyle = `rgb(${v},${v},${v})`;
    bg.lineWidth = 1.1;
    bg.beginPath();
    bg.arc(256, 256, r, 0, Math.PI * 2);
    bg.stroke();
  }
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.anisotropy = 8;

  // 3. Roughness map: slick mirror dead-wax bands vs. crisp micro-grooved playing surface
  const rc = document.createElement("canvas");
  rc.width = 512;
  rc.height = 512;
  const rg = rc.getContext("2d")!;
  rg.fillStyle = "#303030";
  rg.fillRect(0, 0, 512, 512);
  for (let r = 86; r < 248; r += 2) {
    const isGap = [129, 169, 206].some((g) => Math.abs(r - g) < 3) || r < 104;
    const v = isGap ? 14 : 38 + Math.floor(Math.abs(Math.sin(r * 2.3)) * 52);
    rg.strokeStyle = `rgb(${v},${v},${v})`;
    rg.lineWidth = 1.3;
    rg.beginPath();
    rg.arc(256, 256, r, 0, Math.PI * 2);
    rg.stroke();
  }
  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.anisotropy = 8;

  return { map, bumpMap, roughnessMap };
}

/**
 * Loads the Sketchfab "Vinyl Record" by Patrick Matthew (/public/models/vinyl_record.glb),
 * auto-orienting its flat face toward +Z (XY plane) with glossy grooved vinyl PBR maps
 * + customizable matte paper center label + optional cobweb overlay.
 */
function VinylRecordGLB({
  diameter = 2.36,
  waxColor = "#1a1615",
  labelColor = "#A6847B",
  withCobwebs = false,
}: {
  diameter?: number;
  waxColor?: string;
  labelColor?: string;
  withCobwebs?: boolean;
}) {
  const { scene } = useGLTF(VINYL_MODEL_URL);
  const { gl } = useThree();
  const cobwebTex = useMemo(() => (withCobwebs ? createCobwebTexture(false) : null), [withCobwebs]);
  const vinylMaps = useMemo(() => createVinylMaps(waxColor), [waxColor]);
  const vinylEnvMap = useMemo(() => createVinylEnvMap(gl), [gl]);

  useEffect(() => {
    return () => {
      vinylEnvMap?.dispose();
    };
  }, [vinylEnvMap]);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);

    const wrapper = new THREE.Group();
    if (size.y < size.x * 0.3 && size.y < size.z * 0.3) {
      clone.rotation.x = Math.PI / 2;
    } else if (size.x < size.y * 0.3 && size.x < size.z * 0.3) {
      clone.rotation.y = Math.PI / 2;
    }

    wrapper.add(clone);
    wrapper.updateMatrixWorld(true);

    const rotBox = new THREE.Box3().setFromObject(wrapper);
    const rotSize = new THREE.Vector3();
    rotBox.getSize(rotSize);

    const maxSpan = Math.max(rotSize.x, rotSize.y, 0.001);
    const s = diameter / maxSpan;
    clone.scale.setScalar(s);

    wrapper.updateMatrixWorld(true);
    const finalBox = new THREE.Box3().setFromObject(wrapper);
    const finalCenter = new THREE.Vector3();
    finalBox.getCenter(finalCenter);
    clone.position.sub(finalCenter);

    // Apply glossy grooved vinyl PBR material on tracks & crisp matte paper on center label
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const nameLower = mesh.name.toLowerCase();
        const origMat = mesh.material as THREE.MeshStandardMaterial | undefined;
        if (nameLower.includes("label")) {
          mesh.material = new THREE.MeshStandardMaterial({
            color: new THREE.Color(labelColor),
            roughness: 0.72,
            metalness: 0.04,
          });
        } else {
          if (origMat?.normalMap) {
            origMat.normalMap.anisotropy = 8;
          }
          mesh.material = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color("#ffffff"),
            map: vinylMaps.map ?? undefined,
            normalMap: origMat?.normalMap ?? undefined,
            normalScale: new THREE.Vector2(0.18, 0.18),
            roughnessMap: vinylMaps.roughnessMap ?? undefined,
            roughness: 0.28,
            metalness: 0.2,
            clearcoat: 0.72,
            clearcoatRoughness: 0.34,
            iridescence: 0.24,
            iridescenceIOR: 1.45,
            reflectivity: 0.78,
            envMap: vinylEnvMap ?? undefined,
            envMapIntensity: 1.35,
          });
        }
      }
    });

    return wrapper;
  }, [scene, diameter, labelColor, vinylMaps, vinylEnvMap]);

  return (
    <group>
      <primitive object={normalized} />
      {/* Draped glistening cobweb silk over both faces of the CONTEMPLATE vinyl */}
      {withCobwebs && cobwebTex && (
        <>
          <mesh position={[0, 0, 0.022]}>
            <circleGeometry args={[diameter * 0.48, 36]} />
            <meshBasicMaterial
              map={cobwebTex}
              transparent
              opacity={0.74}
              depthWrite={false}
              color="#f4deda"
            />
          </mesh>
          <mesh position={[0, 0, -0.022]} rotation={[0, Math.PI, 0]}>
            <circleGeometry args={[diameter * 0.48, 36]} />
            <meshBasicMaterial
              map={cobwebTex}
              transparent
              opacity={0.74}
              depthWrite={false}
              color="#f4deda"
            />
          </mesh>
        </>
      )}
    </group>
  );
}

/**
 * Loads the Sketchfab "Tree stump with moss" by Delf295 (/public/models/tree_stump_with_moss.glb),
 * planting its mossy roots firmly onto the nocturnal forest floor (y = 0).
 */
function MossyTreeStumpGLB() {
  const { scene } = useGLTF(STUMP_MODEL_URL);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    box.getSize(size);
    const horiz = Math.max(size.x, size.z, 0.001);
    const s = 6.8 / horiz;
    clone.scale.set(s, s * 1.3, s);

    clone.updateMatrixWorld(true);
    const finalBox = new THREE.Box3().setFromObject(clone);
    const finalCenter = new THREE.Vector3();
    finalBox.getCenter(finalCenter);
    clone.position.set(-finalCenter.x, -finalBox.min.y, -finalCenter.z);

    return clone;
  }, [scene]);

  return <primitive object={normalized} />;
}

/**
 * Interactive 3D EP / Single Vinyl Jacket floating directly inside the Moonbeam.
 * - Hover over the sleeve to smoothly slide out the real Sketchfab 3D Vinyl Record model.
 * - Drag to rotate 360° in 3D space (live orientation syncs with HUD Flip button).
 * - On CONTEMPLATE, drapes cobwebs across both jacket & sliding vinyl + perches an animated 3D Recluse Spider.
 */
export function InteractiveEP() {
  const { activeRelease, isContemplateMode, isPlaying, setViewingBack, flipRequestCount, zone, reducedMotion } = useSnooty();
  const rigRef = useRef<THREE.Group>(null);
  const vinylGroupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const lastReportedBackRef = useRef(false);

  const dragRef = useRef({
    dragging: false,
    lastX: 0,
    lastY: 0,
    targetRotY: -0.22,
    targetRotX: 0.08,
    curRotY: -0.22,
    curRotX: 0.08,
  });

  const coverTextures = useMemo(() => {
    if (typeof window === "undefined") return {} as Record<string, THREE.Texture>;
    const loader = new THREE.TextureLoader();
    const urls = ["/artwork/i-fear-the-end.jpg", "/artwork/contemplate.jpg"];
    const map: Record<string, THREE.Texture> = {};
    urls.forEach((url) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 16;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      map[url] = tex;
    });
    return map;
  }, []);

  const sleeveCobwebTex = useMemo(() => createCobwebTexture(false), []);

  const { frontTex, backTex } = useMemo(() => {
    const fTex = coverTextures[activeRelease.coverUrl] ?? null;
    const bTex = createBackCoverTexture(
      activeRelease.id,
      activeRelease.title,
      activeRelease.artist,
      activeRelease.tracklist
    );
    return { frontTex: fTex, backTex: bTex };
  }, [activeRelease, coverTextures]);

  useEffect(() => {
    dragRef.current.targetRotY = -0.22;
    dragRef.current.targetRotX = 0.08;
    lastReportedBackRef.current = false;
    setViewingBack(false);
  }, [activeRelease.id, setViewingBack]);

  useEffect(() => {
    if (flipRequestCount === 0) return;
    const d = dragRef.current;
    const currentlyBack = Math.cos(d.curRotY) < 0;
    const turns = Math.round(d.curRotY / (Math.PI * 2));
    if (currentlyBack) {
      d.targetRotY = turns * Math.PI * 2 - 0.22;
      d.targetRotX = 0.08;
    } else {
      const baseFront = turns * Math.PI * 2;
      d.targetRotY = d.curRotY >= baseFront ? baseFront + Math.PI : baseFront - Math.PI;
      d.targetRotX = 0.05;
    }
  }, [flipRequestCount]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.targetRotY += dx * 0.011;
      dragRef.current.targetRotX = THREE.MathUtils.clamp(
        dragRef.current.targetRotX + dy * 0.008,
        -0.65,
        0.65
      );
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
    };
    const onUp = () => {
      dragRef.current.dragging = false;
      document.body.style.cursor = "auto";
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    dragRef.current.dragging = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    document.body.style.cursor = "grabbing";
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const d = dragRef.current;

    if (rigRef.current) {
      const floatY = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.15) * 0.11;
      rigRef.current.position.y = 2.68 + floatY;

      const idleY = d.dragging || reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 0.6) * 0.06;
      const lerpFactor = reducedMotion ? Math.min(1, dt * 14) : dt * 6;
      d.curRotY = THREE.MathUtils.lerp(d.curRotY, d.targetRotY + idleY, lerpFactor);
      d.curRotX = THREE.MathUtils.lerp(d.curRotX, d.targetRotX, lerpFactor);

      rigRef.current.rotation.y = d.curRotY;
      rigRef.current.rotation.x = d.curRotX;

      const isBackNow = Math.cos(d.curRotY) < 0;
      if (isBackNow !== lastReportedBackRef.current) {
        lastReportedBackRef.current = isBackNow;
        setViewingBack(isBackNow);
      }
    }

    // Hover-to-slide 3D Vinyl Record (rotates around Z when full motion + playing)
    if (vinylGroupRef.current) {
      const wantOut = (hovered || isPlaying) && zone === "home";
      const targetX = wantOut ? 1.18 : 0.0;
      vinylGroupRef.current.position.x = THREE.MathUtils.lerp(
        vinylGroupRef.current.position.x,
        targetX,
        reducedMotion ? Math.min(1, dt * 12) : dt * 5.2
      );
      if (isPlaying && !reducedMotion) {
        vinylGroupRef.current.rotation.z -= dt * 1.55;
      } else if (hovered && !reducedMotion) {
        vinylGroupRef.current.rotation.z = THREE.MathUtils.lerp(
          vinylGroupRef.current.rotation.z,
          -0.55,
          dt * 3
        );
      }
    }
  });

  const jacketMaterials = useMemo(() => {
    const spine = new THREE.MeshStandardMaterial({ color: "#191514", roughness: 0.82 });
    // True-to-original archival cover print: subtle self-illumination preserves full JPG detail
    // without getting washed out or over-tinted by the intense moonlight beam!
    const front = new THREE.MeshStandardMaterial({
      map: frontTex ?? undefined,
      emissiveMap: frontTex ?? undefined,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.62,
      roughness: 0.9,
      metalness: 0.0,
    });
    const back = new THREE.MeshStandardMaterial({
      map: backTex ?? undefined,
      emissiveMap: backTex ?? undefined,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.52,
      roughness: 0.84,
      metalness: 0.02,
    });
    return [spine, spine, spine, spine, front, back];
  }, [frontTex, backTex]);

  const showWebs = isContemplateMode;
  const vinylWaxColor = isContemplateMode ? "#4a0b12" : activeRelease.vinylColor;
  const vinylLabelColor = isContemplateMode ? "#DD0D10" : activeRelease.labelColor;

  return (
    <group
      ref={rigRef}
      position={[0, 2.68, 0.8]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        if (!dragRef.current.dragging) document.body.style.cursor = "grab";
      }}
      onPointerOut={() => {
        setHovered(false);
        if (!dragRef.current.dragging) document.body.style.cursor = "auto";
      }}
      onPointerDown={handlePointerDown}
    >
      {/* Physical 12" Matte Cardboard Jacket */}
      <mesh material={jacketMaterials} castShadow receiveShadow>
        <boxGeometry args={[2.52, 2.52, 0.085]} />
      </mesh>

      {/* Cobwebs & Animated Recluse Spider on CONTEMPLATE sleeve */}
      {showWebs && sleeveCobwebTex && (
        <group>
          <mesh position={[0.78, 0.78, 0.052]} rotation={[0, 0, 0.25]}>
            <planeGeometry args={[1.35, 1.35]} />
            <meshBasicMaterial
              map={sleeveCobwebTex}
              transparent
              opacity={0.82}
              depthWrite={false}
              color="#f5deda"
            />
          </mesh>
          <mesh position={[-0.82, -0.78, 0.052]} rotation={[0, 0, -0.4]}>
            <planeGeometry args={[1.2, 1.2]} />
            <meshBasicMaterial
              map={sleeveCobwebTex}
              transparent
              opacity={0.72}
              depthWrite={false}
              color="#f0d2ce"
            />
          </mesh>
          <mesh position={[-0.78, 0.78, -0.052]} rotation={[0, Math.PI, 0.2]}>
            <planeGeometry args={[1.3, 1.3]} />
            <meshBasicMaterial
              map={sleeveCobwebTex}
              transparent
              opacity={0.74}
              depthWrite={false}
              color="#f0d2ce"
            />
          </mesh>
          <Spider3D
            position={[0.88, 0.92, 0.075]}
            rotation={[Math.PI * 0.5, 0, -0.55]}
            scale={0.42}
          />
        </group>
      )}

      {/* Real 3D Sketchfab Vinyl Record sliding out of the sleeve */}
      <group ref={vinylGroupRef} position={[0, 0, -0.015]}>
        <Suspense fallback={null}>
          <VinylRecordGLB
            diameter={2.36}
            waxColor={vinylWaxColor}
            labelColor={vinylLabelColor}
            withCobwebs={showWebs}
          />
        </Suspense>
      </group>
    </group>
  );
}

/**
 * MERCH Coming Soon 3D Stage (x = 18, z = -6):
 * Features the mossy tree stump ("Tree stump with moss" by Delf295) planted on the forest floor
 * with the 3D Vinyl Record ("Vinyl Record" by Patrick Matthew) gently hovering & spinning above it.
 */
export function MerchShowcase3D() {
  const { activeRelease, isContemplateMode, reducedMotion } = useSnooty();
  const objRef = useRef<THREE.Group>(null);
  const dragRef = useRef({ dragging: false, lastX: 0, rotY: 0 });
  const stumpTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.8, 0);
    return o;
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!dragRef.current.dragging) return;
      dragRef.current.rotY += (e.clientX - dragRef.current.lastX) * 0.012;
      dragRef.current.lastX = e.clientX;
    };
    const onUp = () => {
      dragRef.current.dragging = false;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  useFrame((state, delta) => {
    if (objRef.current) {
      if (!dragRef.current.dragging && !reducedMotion) {
        dragRef.current.rotY += delta * 0.42;
      }
      objRef.current.rotation.y = dragRef.current.rotY;
      const bob = reducedMotion ? 0 : Math.sin(state.clock.elapsedTime * 1.25) * 0.14;
      objRef.current.position.y = 3.4 + bob;
    }
  });

  const merchWaxColor = isContemplateMode ? "#4a0b12" : activeRelease.vinylColor;
  const merchLabelColor = isContemplateMode ? "#DD0D10" : activeRelease.labelColor;

  return (
    <group position={[18, 0, -6]}>
      <primitive object={stumpTarget} />

      {/* Mossy Tree Stump grounded on the dark forest floor */}
      <Suspense fallback={null}>
        <MossyTreeStumpGLB />
      </Suspense>

      {/* Overhead back-angled moonlight illuminating the mossy stump & rim of hovering vinyl
          without creating harsh front-face point-light blobs or specular fireflies */}
      <spotLight
        position={[0, 12.0, -3.5]}
        target={stumpTarget}
        color={isContemplateMode ? "#f0a0a2" : "#ece2da"}
        intensity={90}
        angle={0.55}
        penumbra={0.9}
        distance={28}
        decay={1.4}
      />
      {/* Gentle low-ground moss bounce aimed at the stump base (below the vinyl reflection plane) */}
      <pointLight position={[0, 0.85, 3.6]} color="#7f8f82" intensity={5.5} distance={8} decay={2} />

      {/* 3D Vinyl Record hovering above the mossy stump (drag to spin) */}
      <group
        ref={objRef}
        position={[0, 3.4, 0]}
        onPointerDown={(e) => {
          e.stopPropagation();
          dragRef.current.dragging = true;
          dragRef.current.lastX = e.clientX;
        }}
        onPointerOver={() => {
          document.body.style.cursor = "grab";
        }}
        onPointerOut={() => {
          if (!dragRef.current.dragging) document.body.style.cursor = "auto";
        }}
      >
        <Suspense fallback={null}>
          <VinylRecordGLB
            diameter={2.55}
            waxColor={merchWaxColor}
            labelColor={merchLabelColor}
            withCobwebs={isContemplateMode}
          />
        </Suspense>
      </group>
    </group>
  );
}
