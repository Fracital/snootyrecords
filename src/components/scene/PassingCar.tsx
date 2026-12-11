"use client";

import React, { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { getRoadCenterX } from "./WetHighway";
import { useSnooty } from "@/context/SnootyContext";

const CAR_MODEL_URL = "/models/old_rusty_car_2.glb";

const HEADLIGHT_CONE_FRAG = /* glsl */ `
  uniform vec3 uColor;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;

  void main() {
    vec3 vd = normalize(vViewPos);
    float fresnel = pow(abs(dot(vd, normalize(vNormal))), 1.6);
    float fade = smoothstep(0.0, 0.85, vUv.y) * smoothstep(1.0, 0.88, vUv.y);
    gl_FragColor = vec4(uColor, fresnel * fade * 0.30);
  }
`;

const HEADLIGHT_CONE_VERT = /* glsl */ `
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

/**
 * Loads the Sketchfab "Old Rusty Car 2" by Renafox (/public/models/old_rusty_car_2.glb).
 * Strips the baked Sketchfab floor shadow plane (Plane001), scales to big wide classic 1950s
 * American land-yacht proportions (~5.55m long, extra wide stance), and grounds wheels on y = 0.
 */
function RustyCarGLB() {
  const { scene } = useGLTF(CAR_MODEL_URL);

  const normalized = useMemo(() => {
    const clone = scene.clone(true);

    clone.traverse((obj) => {
      if (obj.name.toLowerCase().includes("plane")) {
        obj.visible = false;
      } else if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3();
    clone.traverse((obj) => {
      if (obj.visible && (obj as THREE.Mesh).isMesh) {
        box.expandByObject(obj);
      }
    });

    const size = new THREE.Vector3();
    box.getSize(size);
    const horizLen = Math.max(size.x, size.z, 0.001);
    const baseScale = 5.55 / horizLen;

    // Wider vintage American boat-car proportions
    if (size.x > size.z * 1.15) {
      clone.rotation.y = Math.PI / 2;
      clone.scale.set(baseScale, baseScale * 1.06, baseScale * 1.14);
    } else {
      clone.scale.set(baseScale * 1.14, baseScale * 1.06, baseScale);
    }

    clone.updateMatrixWorld(true);
    const finalBox = new THREE.Box3();
    clone.traverse((obj) => {
      if (obj.visible && (obj as THREE.Mesh).isMesh) {
        finalBox.expandByObject(obj);
      }
    });
    const finalCenter = new THREE.Vector3();
    finalBox.getCenter(finalCenter);

    clone.position.set(-finalCenter.x, -finalBox.min.y, -finalCenter.z);
    return clone;
  }, [scene]);

  return <primitive object={normalized} />;
}

useGLTF.preload(CAR_MODEL_URL);

/**
 * Occasional classic rusty car emerging from the distant upper-right highway mist,
 * driving on the American right-hand oncoming lane toward the viewer and passing through.
 * Headlights glow warm vintage tungsten normally, and shift to ominous red when CONTEMPLATE is active.
 *
 * Credit: "Old Rusty Car 2" by Renafox (https://sketchfab.com/3d-models/old-rusty-car-2-544aa41de67b48cf89f8fcc2bb06e8f4)
 */
export function PassingCar() {
  const { carTriggerCount, isContemplateMode, carStateRef, reducedMotion } = useSnooty();
  const groupRef = useRef<THREE.Group>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);

  const bulbMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(4.5, 4.1, 3.2),
        toneMapped: false,
      }),
    []
  );

  const warmBeamCol = useMemo(() => new THREE.Color(1.0, 0.94, 0.8), []);
  const redBeamCol = useMemo(() => new THREE.Color(1.0, 0.14, 0.14), []);
  const curBeamCol = useMemo(() => new THREE.Color(1.0, 0.94, 0.8), []);

  const warmSpotCol = useMemo(() => new THREE.Color("#fff0cc"), []);
  const redSpotCol = useMemo(() => new THREE.Color("#ff2226"), []);
  const curSpotCol = useMemo(() => new THREE.Color("#fff0cc"), []);

  const warmBulbCol = useMemo(() => new THREE.Color(4.5, 4.1, 3.2), []);
  const redBulbCol = useMemo(() => new THREE.Color(4.8, 0.28, 0.24), []);
  const curBulbCol = useMemo(() => new THREE.Color(4.5, 4.1, 3.2), []);

  const stateRef = useRef({
    active: false,
    z: -102,
    speed: 22,
    nextSpawn: 1.4,
  });

  useEffect(() => {
    if (carTriggerCount > 0) {
      stateRef.current.active = true;
      stateRef.current.z = -100;
      stateRef.current.speed = 23 + Math.random() * 5;
    }
  }, [carTriggerCount]);

  const coneMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HEADLIGHT_CONE_VERT,
        fragmentShader: HEADLIGHT_CONE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uColor: { value: new THREE.Color(1.0, 0.94, 0.8) },
        },
      }),
    []
  );

  useFrame((clockState, delta) => {
    const dt = Math.min(delta, 0.05);
    const s = stateRef.current;

    if (reducedMotion) {
      s.active = false;
      if (groupRef.current) groupRef.current.visible = false;
      if (spotRef.current) spotRef.current.visible = false;
      carStateRef.current.active = false;
      return;
    }

    const isRed = isContemplateMode;

    // Smoothly transition headlights between warm vintage white and CONTEMPLATE crimson red
    const lerpRate = Math.min(1, dt * 3.5);
    curBeamCol.lerp(isRed ? redBeamCol : warmBeamCol, lerpRate);
    curSpotCol.lerp(isRed ? redSpotCol : warmSpotCol, lerpRate);
    curBulbCol.lerp(isRed ? redBulbCol : warmBulbCol, lerpRate);

    coneMat.uniforms.uColor.value.copy(curBeamCol);
    bulbMat.color.copy(curBulbCol);

    if (!s.active) {
      if (clockState.clock.elapsedTime >= s.nextSpawn) {
        s.active = true;
        s.z = -104;
        s.speed = 21 + Math.random() * 7;
      }
    }

    if (groupRef.current) groupRef.current.visible = s.active;
    if (spotRef.current) spotRef.current.visible = s.active;
    carStateRef.current.active = s.active;
    carStateRef.current.z = s.z;
    carStateRef.current.isRed = isRed;
    if (!s.active || !groupRef.current) return;

    s.z += s.speed * dt;
    // American right-hand traffic: oncoming car stays cleanly in its own right lane (-X from viewer POV)
    const xNow = getRoadCenterX(s.z) - 1.8;
    const xAhead = getRoadCenterX(s.z + 3.0) - 1.8;
    const yaw = Math.atan2(xAhead - xNow, 3.0);

    groupRef.current.position.set(xNow, 0.02, s.z);
    groupRef.current.rotation.y = yaw;

    spotTarget.position.set(xAhead + Math.sin(yaw) * 14, 0.4, s.z + 18);

    if (spotRef.current) {
      const fade = s.z > 8 ? Math.max(0, 1 - (s.z - 8) / 8) : 1;
      spotRef.current.color.copy(curSpotCol);
      spotRef.current.intensity = 105 * fade;
    }

    if (s.z > 17) {
      s.active = false;
      s.nextSpawn = clockState.clock.elapsedTime + 9 + Math.random() * 7;
    }
  });

  return (
    <>
      <primitive object={spotTarget} />
      <group ref={groupRef} visible={false}>
        <Suspense fallback={null}>
          <RustyCarGLB />
        </Suspense>

        {/* Twin Blazing Headlights + Volumetric Cones aligned to the wider classic DeSoto nose */}
        {[-0.86, 0.86].map((lx, i) => (
          <group key={i} position={[lx, 0.78, 2.72]}>
            <mesh material={bulbMat}>
              <sphereGeometry args={[0.16, 12, 12]} />
            </mesh>
            <mesh
              position={[0, -0.06, 6.8]}
              rotation={[-Math.PI / 2 - 0.04, 0, 0]}
              material={coneMat}
            >
              <cylinderGeometry args={[0.2, 2.75, 13.6, 24, 1, true]} />
            </mesh>
          </group>
        ))}

        {/* Crimson Taillights */}
        {[-0.86, 0.86].map((lx, i) => (
          <mesh key={i} position={[lx, 0.78, -2.72]}>
            <boxGeometry args={[0.3, 0.14, 0.06]} />
            <meshBasicMaterial color={[3.4, 0.2, 0.2]} toneMapped={false} />
          </mesh>
        ))}

        {/* Real-time Spotlight illuminating wet asphalt & roadside grass */}
        <spotLight
          ref={spotRef}
          position={[0, 0.84, 2.76]}
          target={spotTarget}
          color="#fff0cc"
          intensity={105}
          distance={50}
          angle={0.6}
          penumbra={0.8}
          decay={1.4}
        />
      </group>
    </>
  );
}
