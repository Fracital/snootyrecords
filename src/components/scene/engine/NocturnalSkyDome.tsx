"use client";

import React, { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import { WET_UNIFORMS } from "./graphicsEngine";

/**
 * Far-plane pinned procedural nocturnal sky dome adapted from kewl's sky-shader.ts.
 * Features drifting multi-octave fbm night clouds with moonlit self-shadowing, high cirrus
 * wisps, subtle twinkling stars through cloud breaks, smooth horizon mist, and 8-bit dither
 * noise to eliminate color banding in dark gradients.
 */
const SKY_VERTEX = /* glsl */ `
varying vec3 vSkyDirection;
void main() {
  vSkyDirection = position;
  vec4 clip = projectionMatrix * viewMatrix * vec4(cameraPosition + position * 50.0, 1.0);
  gl_Position = clip.xyww;
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uNadir;
uniform vec3 uMoonDirection;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform vec3 uMistGlow;
uniform float uTime;
uniform float uStars;
uniform float uCloudCover;
uniform float uPulse;

varying vec3 vSkyDirection;

float skyHash(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float skyNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = skyHash(vec3(i, 0.0));
  float b = skyHash(vec3(i + vec2(1.0, 0.0), 0.0));
  float c = skyHash(vec3(i + vec2(0.0, 1.0), 0.0));
  float e = skyHash(vec3(i + vec2(1.0, 1.0), 0.0));
  return mix(mix(a, b, u.x), mix(c, e, u.x), u.y);
}

#if SKY_TIER == 0
#define SKY_OCTAVES 3
#else
#define SKY_OCTAVES 5
#endif

float skyFbm(vec2 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < SKY_OCTAVES; i++) {
    sum += amp * skyNoise(p);
    p = p * 2.03 + vec2(17.1, 9.7);
    amp *= 0.5;
  }
  return sum;
}

vec3 skyAuthored(vec3 d) {
  if (d.y >= 0.0) return mix(uHorizon, uZenith, pow(d.y, 0.52));
  return mix(uHorizon, uNadir, pow(min(-d.y * 3.0, 1.0), 0.6));
}

void main() {
  vec3 d = normalize(vSkyDirection);
  vec3 col = skyAuthored(d);

  // Subtle nocturnal horizon haze glow behind the highway mist
  float horizonBand = exp(-max(d.y + 0.01, 0.0) * 7.5) * smoothstep(-0.22, 0.02, d.y);
  col += uMistGlow * horizonBand * (0.26 + uPulse * 0.08);

  // Drifting night clouds projected onto sky ceiling (lit & self-shadowed by the Moon)
  float cover = 0.0;
  if (d.y > 0.0) {
    vec2 drift = vec2(uTime * 0.008, uTime * 0.003);
    vec2 p = d.xz / (d.y + 0.11) * 1.45 + drift;
    float n = skyFbm(p);
    float lo = mix(0.68, 0.34, uCloudCover);
    float density = smoothstep(lo, lo + 0.28, n);
    density = mix(smoothstep(lo, lo + 0.28, 0.5), density, smoothstep(0.02, 0.36, d.y));
    float fade = smoothstep(0.0, 0.2, d.y);
    cover = density * fade;

    float light = 0.58;
    #if SKY_TIER >= 2
    // Self-shadow toward the Moon so cloud rims catch silver/crimson moonlight
    float ahead = skyFbm(p + normalize(uMoonDirection.xz + vec2(0.0, -0.001)) * 0.11);
    light = clamp(0.56 + (n - ahead) * 2.4, 0.14, 1.0);
    #endif

    // Moonlit cloud silver-lining scatter around the high Moon
    float moonDot = max(dot(d, uMoonDirection), 0.0);
    float moonScatter = pow(moonDot, 5.0) * 0.9 + pow(moonDot, 22.0) * 1.35;

    vec3 cloud = mix(uCloudShade, uCloudLit, light);
    cloud *= 0.8 + moonScatter * (0.65 + uPulse * 0.22);

    #if SKY_TIER >= 2
    vec2 q = d.xz / (d.y + 0.22) * vec2(0.85, 3.0) + vec2(uTime * 0.0025, 0.0);
    float cirrus = smoothstep(0.54, 0.88, skyFbm(q)) * fade * 0.32;
    col = mix(col, uCloudLit * (0.85 + moonScatter * 0.5), cirrus * (1.0 - density));
    #endif

    col = mix(col, cloud, cover * 0.88);
  }

  // Subtle distant stars peeking through cloud breaks high above the treeline
  if (d.y > 0.06 && uStars > 0.0) {
    vec3 q = d * 195.0;
    vec3 f = fract(q) - 0.5;
    float h = skyHash(floor(q));
    float star = step(0.9964, h) * (1.0 - smoothstep(0.0, 0.32, length(f)));
    float twinkle = 0.72 + 0.28 * sin(uTime * (1.8 + h * 4.5) + h * 40.0);
    col += vec3(0.92, 0.88, 0.85) * star * twinkle * uStars * smoothstep(0.1, 0.42, d.y) * (1.0 - cover * 0.92);
  }

  gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // Half-LSB dither prevents dark gradient banding on 8-bit displays
  gl_FragColor.rgb += (skyHash(vec3(gl_FragCoord.xy, fract(uTime))) - 0.5) / 255.0;
}
`;

// Snooty's exact nocturnal artwork palette (warm dark sepia-charcoal sky -> crimson-tinted mist on CONTEMPLATE)
const BONE_PALETTE = {
  zenith: new THREE.Color("#070607"),
  horizon: new THREE.Color("#1c1513"),
  nadir: new THREE.Color("#060505"),
  cloudLit: new THREE.Color("#3b2e29"),
  cloudShade: new THREE.Color("#100c0b"),
  mistGlow: new THREE.Color("#523f38"),
};

const CRIMSON_PALETTE = {
  zenith: new THREE.Color("#090405"),
  horizon: new THREE.Color("#290e10"),
  nadir: new THREE.Color("#070404"),
  cloudLit: new THREE.Color("#5c1c20"),
  cloudShade: new THREE.Color("#140708"),
  mistGlow: new THREE.Color("#8a1e22"),
};

const MOON_DIR = new THREE.Vector3(0, 22.0, -58).normalize();

export function NocturnalSkyDome() {
  const { isContemplateMode, zone, reducedMotion, beatPulseRef } = useSnooty();

  const material = useMemo(() => {
    const tier = reducedMotion ? 0 : 2;
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: `#define SKY_TIER ${tier}\n${SKY_FRAGMENT}`,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: true,
      depthFunc: THREE.LessEqualDepth,
      fog: false,
      uniforms: {
        uZenith: { value: BONE_PALETTE.zenith.clone() },
        uHorizon: { value: BONE_PALETTE.horizon.clone() },
        uNadir: { value: BONE_PALETTE.nadir.clone() },
        uMoonDirection: { value: MOON_DIR.clone() },
        uCloudLit: { value: BONE_PALETTE.cloudLit.clone() },
        uCloudShade: { value: BONE_PALETTE.cloudShade.clone() },
        uMistGlow: { value: BONE_PALETTE.mistGlow.clone() },
        uTime: { value: 0 },
        uStars: { value: 0.65 },
        uCloudCover: { value: 0.52 },
        uPulse: { value: 0 },
      },
    });
  }, [reducedMotion]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const lerp = Math.min(1, dt * 2.4);
    const target = isContemplateMode || zone === "radio" ? CRIMSON_PALETTE : BONE_PALETTE;

    material.uniforms.uZenith.value.lerp(target.zenith, lerp);
    material.uniforms.uHorizon.value.lerp(target.horizon, lerp);
    material.uniforms.uNadir.value.lerp(target.nadir, lerp);
    material.uniforms.uCloudLit.value.lerp(target.cloudLit, lerp);
    material.uniforms.uCloudShade.value.lerp(target.cloudShade, lerp);
    material.uniforms.uMistGlow.value.lerp(target.mistGlow, lerp);
    material.uniforms.uTime.value = reducedMotion ? 12.0 : state.clock.elapsedTime;
    material.uniforms.uPulse.value = reducedMotion ? 0 : beatPulseRef.current;

    // Sync wet highway puddle reflections to the live nocturnal sky palette
    WET_UNIFORMS.uWetTime.value = reducedMotion ? 0 : state.clock.elapsedTime % 3600;
    WET_UNIFORMS.uWetZenith.value
      .copy(material.uniforms.uCloudLit.value)
      .multiplyScalar(1.35);
    WET_UNIFORMS.uWetHorizon.value
      .copy(material.uniforms.uMistGlow.value)
      .multiplyScalar(1.1);
  });

  return (
    <mesh
      frustumCulled={false}
      renderOrder={1e6}
      raycast={() => {}}
      material={material}
    >
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
}
