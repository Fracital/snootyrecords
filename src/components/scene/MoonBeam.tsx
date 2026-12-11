"use client";

import React, { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPosition;

  void main() {
    vUv = uv;
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

// Volumetric crepuscular moonlight ray shader: distinct luminous god-rays fanning straight down
// from the high Moon apex through nocturnal mist, shifting fully crimson on CONTEMPLATE.
const BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uApexColor;
  uniform float uIntensity;
  uniform float uRayContrast;
  uniform float uPhaseOffset;
  uniform float uTime;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPosition;

  void main() {
    vec3 viewDir = normalize(vViewPosition);
    float ndotv = max(0.0, dot(viewDir, normalize(vNormal)));
    float fresnel = pow(ndotv, 1.28);

    // Continuous vertical attenuation from Moon apex (vUv.y = 1.0) down toward highway (vUv.y = 0.0)
    float topSoft = smoothstep(1.0, 0.97, vUv.y);
    float bottomFade = pow(smoothstep(0.0, 0.42, vUv.y), 0.88);
    float vertical = topSoft * bottomFade;

    // Crepuscular god-ray light shafts radiating along constant-angle rays from the Moon apex
    float ang = vUv.x * 6.2831853 + uPhaseOffset;
    float r1 = pow(0.5 + 0.5 * sin(ang * 9.0 + 0.7 + uTime * 0.14), 2.5);
    float r2 = pow(0.5 + 0.5 * sin(ang * 17.0 - 1.3 - uTime * 0.18), 3.2);
    float r3 = pow(0.5 + 0.5 * sin(ang * 29.0 + 2.4 + uTime * 0.10), 4.0);
    float rawShafts = clamp(r1 * 0.58 + r2 * 0.54 + r3 * 0.42, 0.0, 1.45);

    // Rays converge smoothly right at the Moon rim and separate cleanly as they descend
    float raySpread = 1.0 - smoothstep(0.84, 0.99, vUv.y);
    float rayPattern = mix(1.0, mix(1.0 - uRayContrast, 0.35 + rawShafts * 1.15, uRayContrast), raySpread);

    // Gentle misty air drift along the shafts
    float mistDrift = 0.94 + 0.06 * sin(vUv.y * 5.0 - uTime * 0.55 + ang * 2.0);
    float coreBoost = mix(0.66, 1.38, smoothstep(0.16, 0.94, vUv.y));

    vec3 col = mix(uColor, uApexColor, smoothstep(0.32, 0.95, vUv.y));
    // Subtle extra highlight on the brightest ray cores
    col += uApexColor * max(0.0, rawShafts - 0.85) * 0.28 * raySpread;

    float alpha = clamp(fresnel * vertical * coreBoost * rayPattern * mistDrift * uIntensity, 0.0, 0.96);
    gl_FragColor = vec4(col, alpha);
  }
`;

const MOON_POS = new THREE.Vector3(0, 22.0, -58);
// Mostly-vertical cones behind the EP (z = -40 vs EP z = +0.8) so intense lunar rays pour straight
// from the Moon and frame the artwork dramatically without washing out cover detail.
const BEAM_END = new THREE.Vector3(0, -4.5, -40);

export function MoonBeam() {
  const { activeRelease, isContemplateMode, beatPulseRef, reducedMotion } = useSnooty();
  const spotRef = useRef<THREE.SpotLight>(null);
  const moonRef = useRef<THREE.Mesh>(null);
  const moonMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const haloRef = useRef<THREE.Sprite>(null);

  const targetBeamColor = useMemo(() => new THREE.Color(), []);
  const currentBeamColor = useMemo(() => new THREE.Color("#DFD0C6"), []);

  const boneApex = useMemo(() => new THREE.Color("#FFF9F2"), []);
  const redApex = useMemo(() => new THREE.Color("#FF3B36"), []);
  const currentApexColor = useMemo(() => new THREE.Color("#FFF9F2"), []);

  const boneMoonHdr = useMemo(() => new THREE.Color(3.1, 2.95, 2.75), []);
  const redMoonHdr = useMemo(() => new THREE.Color(4.4, 0.24, 0.18), []);
  const currentMoonHdr = useMemo(() => new THREE.Color(3.1, 2.95, 2.75), []);

  const boneHaloColor = useMemo(() => new THREE.Color("#E8D8CC"), []);
  const redHaloColor = useMemo(() => new THREE.Color("#FF1B22"), []);
  const currentHaloColor = useMemo(() => new THREE.Color("#E8D8CC"), []);

  const neutralLight = useMemo(() => new THREE.Color("#F4ECE8"), []);
  const spotColor = useMemo(() => new THREE.Color("#DFD0C6"), []);

  // Primary volumetric ray-shaft moonbeam
  const innerBeamMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color("#DFD0C6") },
        uApexColor: { value: new THREE.Color("#FFF9F2") },
        uIntensity: { value: 0.62 },
        uRayContrast: { value: 0.72 },
        uPhaseOffset: { value: 0.0 },
        uTime: { value: 0 },
      },
    });
  }, []);

  // Secondary wider outer crepuscular ray fan (pure atmospheric shafts radiating past the inner cone)
  const outerRaysMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide,
      uniforms: {
        uColor: { value: new THREE.Color("#DFD0C6") },
        uApexColor: { value: new THREE.Color("#FFF9F2") },
        uIntensity: { value: 0.34 },
        uRayContrast: { value: 0.95 },
        uPhaseOffset: { value: 1.9 },
        uTime: { value: 0 },
      },
    });
  }, []);

  // Circular atmospheric lunar corona with delicate misty light rays (echoing the EP artwork's Moon)
  const haloTexture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const size = 512;
    const cx = size * 0.5;
    const cy = size * 0.5;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const g = c.getContext("2d");
    if (!g) return null;

    // Soft radial lunar mist halo
    const grad = g.createRadialGradient(cx, cy, 10, cx, cy, size * 0.48);
    grad.addColorStop(0, "rgba(255, 252, 248, 0.94)");
    grad.addColorStop(0.16, "rgba(250, 242, 236, 0.48)");
    grad.addColorStop(0.42, "rgba(225, 210, 200, 0.16)");
    grad.addColorStop(0.76, "rgba(195, 180, 172, 0.03)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);

    // Subtle soft-feathered crepuscular mist rays fanning organically from the Moon disc
    g.save();
    g.filter = "blur(9px)";
    const rayAngles = [0.18, 0.72, 1.38, 1.92, 2.55, 3.28, 3.88, 4.52, 5.15, 5.78];
    rayAngles.forEach((angle, idx) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(angle);
      const len = size * (idx % 2 === 0 ? 0.44 : 0.34);
      const width = idx % 3 === 0 ? 18 : 11;
      const rGrad = g.createLinearGradient(0, 0, len, 0);
      rGrad.addColorStop(0, "rgba(255, 250, 246, 0.30)");
      rGrad.addColorStop(0.38, "rgba(250, 240, 234, 0.11)");
      rGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = rGrad;
      g.beginPath();
      g.moveTo(0, -width * 0.25);
      g.lineTo(len, -width);
      g.lineTo(len, width);
      g.lineTo(0, width * 0.25);
      g.closePath();
      g.fill();
      g.restore();
    });
    g.restore();

    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }, []);

  // Exact geometry aligning both volumetric ray cones to the Moon apex
  const { beamPos, beamQuat, beamLength } = useMemo(() => {
    const mid = MOON_POS.clone().add(BEAM_END).multiplyScalar(0.5);
    const dir = MOON_POS.clone().sub(BEAM_END);
    const len = dir.length();
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.normalize()
    );
    return { beamPos: mid, beamQuat: quat, beamLength: len };
  }, []);

  const spotTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(0, 0.8, 0.8);
    return o;
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    beatPulseRef.current = Math.max(0, beatPulseRef.current - dt * 2.2);
    const pulse = beatPulseRef.current;
    const lerpRate = Math.min(1, dt * 3.0);

    // Smooth crimson blood-moon + red ray transition when CONTEMPLATE is active (single or EP track 3)
    targetBeamColor.set(isContemplateMode ? "#EA1820" : activeRelease.beamColor);
    currentBeamColor.lerp(targetBeamColor, lerpRate);
    currentApexColor.lerp(isContemplateMode ? redApex : boneApex, lerpRate);
    currentMoonHdr.lerp(isContemplateMode ? redMoonHdr : boneMoonHdr, lerpRate);
    currentHaloColor.lerp(isContemplateMode ? redHaloColor : boneHaloColor, lerpRate);

    const t = reducedMotion ? 0 : state.clock.elapsedTime;

    innerBeamMaterial.uniforms.uColor.value.copy(currentBeamColor);
    innerBeamMaterial.uniforms.uApexColor.value.copy(currentApexColor);
    innerBeamMaterial.uniforms.uIntensity.value = (isContemplateMode ? 0.72 : 0.62) + pulse * 0.24;
    innerBeamMaterial.uniforms.uTime.value = t;

    outerRaysMaterial.uniforms.uColor.value.copy(currentBeamColor);
    outerRaysMaterial.uniforms.uApexColor.value.copy(currentApexColor);
    outerRaysMaterial.uniforms.uIntensity.value = (isContemplateMode ? 0.42 : 0.34) + pulse * 0.16;
    outerRaysMaterial.uniforms.uTime.value = t;

    if (spotRef.current) {
      spotColor.copy(currentBeamColor).lerp(neutralLight, isContemplateMode ? 0.04 : 0.16);
      spotRef.current.color.copy(spotColor);
      spotRef.current.intensity = (isContemplateMode ? 115 : 96) + pulse * 36;
    }
    if (moonRef.current) {
      moonRef.current.scale.setScalar(1 + pulse * 0.07);
    }
    if (moonMatRef.current) {
      moonMatRef.current.color.copy(currentMoonHdr);
    }
    if (haloRef.current) {
      const hs = 22.0 + pulse * 3.8;
      haloRef.current.scale.set(hs, hs, 1);
      (haloRef.current.material as THREE.SpriteMaterial).color.copy(currentHaloColor);
    }
  });

  return (
    <group>
      <primitive object={spotTarget} />

      {/* Full Moon high in the distant open night sky (shifts to glowing crimson Blood Moon on CONTEMPLATE) */}
      <mesh ref={moonRef} position={MOON_POS}>
        <sphereGeometry args={[1.45, 32, 32]} />
        <meshBasicMaterial ref={moonMatRef} color={[3.1, 2.95, 2.75]} toneMapped={false} fog={false} />
      </mesh>

      {/* Atmospheric lunar corona with delicate radial mist rays */}
      {haloTexture && (
        <sprite ref={haloRef} position={[MOON_POS.x, MOON_POS.y, MOON_POS.z + 0.5]} scale={[22, 22, 1]}>
          <spriteMaterial
            map={haloTexture}
            transparent
            opacity={0.95}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            fog={false}
          />
        </sprite>
      )}

      {/* Primary Crepuscular Moonlight Ray Cone descending from the Moon behind the EP */}
      <mesh
        position={beamPos}
        quaternion={beamQuat}
        material={innerBeamMaterial}
        renderOrder={1}
      >
        <cylinderGeometry args={[1.38, 13.8, beamLength, 72, 1, true]} />
      </mesh>

      {/* Secondary Wider Outer God-Ray Fan pouring through the misty treeline */}
      {!reducedMotion && (
        <mesh
          position={beamPos}
          quaternion={beamQuat}
          material={outerRaysMaterial}
          renderOrder={1}
        >
          <cylinderGeometry args={[1.45, 19.2, beamLength, 72, 1, true]} />
        </mesh>
      )}

      {/* Overhead Moonlight illuminating highway, flanking trees, and rim of 3D EP from behind */}
      <spotLight
        ref={spotRef}
        position={[0, 14.5, -18]}
        target={spotTarget}
        angle={0.46}
        penumbra={0.85}
        intensity={96}
        distance={58}
        decay={1.4}
      />
    </group>
  );
}
