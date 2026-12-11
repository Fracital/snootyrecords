"use client";

import React, { ComponentRef, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, Bloom, Noise, Vignette, ToneMapping } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { useSnooty } from "@/context/SnootyContext";
import {
  DynamicResolution,
  GpuWorkTimer,
  HALF_RESOLUTION_BLOOM_LEVELS,
  halfResolutionBloom,
  resolutionBounds,
  sceneMultisampling,
  type MipmapBloom,
} from "./graphicsEngine";

/**
 * Production WebGL2 graphics pipeline adapted from kewl's HighGraphics + FrameBudget + GraphicsRecovery:
 * - Graceful WebGL context loss & restoration (retires/remounts composer targets safely)
 * - Async background shader pre-compilation (gl.compileAsync) to prevent first-frame hitches
 * - Hardware GPU timer (EXT_disjoint_timer_query_webgl2) + automatic Dynamic Resolution Scaling
 * - Half-resolution 7-level Mipmap Bloom (~75% GPU fillrate reduction, identical dreamy lunar glow)
 * - Skipped MSAA depth buffer resolves (resolveDepthBuffer = false) + smart MSAA pixel budget
 * - Filmic AgX Tone Mapping for natural nocturnal highlight rolloff
 */
export function GraphicsPipeline() {
  const { reducedMotion } = useSnooty();
  const { gl, size, scene, camera } = useThree();
  const [contextAvailable, setContextAvailable] = useState(true);
  const [renderDpr, setRenderDpr] = useState<number>(() =>
    typeof window !== "undefined" ? Math.min(window.devicePixelRatio || 1, 2) : 1
  );

  // 1. WebGL context loss / restore recovery (prevents dead black canvas on GPU pressure or tab sleep)
  useLayoutEffect(() => {
    const canvas = gl.domElement;
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextAvailable(false);
    };
    const onRestored = () => {
      setContextAvailable(true);
    };
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    return () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, [gl]);

  // 2. Background async shader pre-compilation so switching to CONTEMPLATE / /merch never hitches
  useEffect(() => {
    if (!contextAvailable) return;
    let active = true;
    const handle = requestAnimationFrame(() => {
      if (!active || gl.getContext().isContextLost()) return;
      try {
        void gl.compileAsync(scene, camera).catch(() => {});
      } catch {
        // Older drivers fall back to on-demand compilation
      }
    });
    return () => {
      active = false;
      cancelAnimationFrame(handle);
    };
  }, [gl, scene, camera, contextAvailable]);

  // 3. Apply initial resolution bounds (with software-GL detection & Lite cap)
  useEffect(() => {
    if (!contextAvailable) return;
    const rawCtx = gl.getContext();
    const ext = rawCtx.getExtension("WEBGL_debug_renderer_info");
    const rendererName = ext
      ? String(rawCtx.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : "WebGL";
    const isSoftware = /swiftshader|llvmpipe|software|basic render/i.test(rendererName);
    const bounds = resolutionBounds(
      reducedMotion,
      size.width,
      size.height,
      window.devicePixelRatio || 1,
      isSoftware
    );
    gl.setPixelRatio(bounds.max);
    setRenderDpr(bounds.max);
  }, [gl, size.width, size.height, reducedMotion, contextAvailable]);

  // In Lite / Reduced Motion mode, bypass EffectComposer and apply AgX tone mapping directly on the canvas
  useEffect(() => {
    gl.toneMapping = reducedMotion ? THREE.AgXToneMapping : THREE.NoToneMapping;
    gl.toneMappingExposure = 1.05;
  }, [gl, reducedMotion]);

  if (!contextAvailable || reducedMotion) return null;

  return <PostProcessingStack renderDpr={renderDpr} onScaleChange={setRenderDpr} />;
}

function PostProcessingStack({
  renderDpr,
  onScaleChange,
}: {
  renderDpr: number;
  onScaleChange: (scale: number) => void;
}) {
  const composerRef = useRef<ComponentRef<typeof EffectComposer>>(null);
  const bloomRef = useRef<ComponentRef<typeof Bloom>>(null);
  const { gl, size } = useThree();
  const [bloomInstance, setBloomInstance] = useState<ComponentRef<typeof Bloom> | null>(null);

  // Same-frame hardware GPU work timer + Dynamic Resolution Scaler (brackets EffectComposer priority 1)
  const gpuTimerRef = useRef<GpuWorkTimer | null>(null);
  const dynResRef = useRef<DynamicResolution | null>(null);
  const gpuSamplesRef = useRef<{ at: number; ms: number }[]>([]);
  const measuringRef = useRef(false);
  const lastMeasureAtRef = useRef(0);
  const lastEvalAtRef = useRef(0);

  useEffect(() => {
    const rawCtx = gl.getContext();
    const ext = rawCtx.getExtension("WEBGL_debug_renderer_info");
    const rendererName = ext
      ? String(rawCtx.getParameter(ext.UNMASKED_RENDERER_WEBGL))
      : "WebGL";
    const isSoftware = /swiftshader|llvmpipe|software|basic render/i.test(rendererName);
    const bounds = resolutionBounds(
      false,
      size.width,
      size.height,
      window.devicePixelRatio || 1,
      isSoftware
    );
    dynResRef.current = new DynamicResolution(bounds.max, bounds.min, !isSoftware);
    gpuSamplesRef.current = [];

    const timer =
      rawCtx instanceof WebGL2RenderingContext ? new GpuWorkTimer(rawCtx) : null;
    gpuTimerRef.current = timer;

    return () => {
      timer?.dispose();
      gpuTimerRef.current = null;
      measuringRef.current = false;
    };
  }, [gl, size.width, size.height]);

  // Pre-render pass (priority -10): sync Bloom/composer buffers & begin GPU query before draw
  useFrame(() => {
    if (bloomRef.current !== bloomInstance) {
      setBloomInstance(bloomRef.current);
    }
    const comp = composerRef.current;
    if (comp) {
      // Skip expensive MSAA depth buffer resolves (Bloom & ToneMapping never read depth)
      const inputBuf = comp.inputBuffer as THREE.WebGLRenderTarget & {
        resolveDepthBuffer?: boolean;
      };
      const outputBuf = comp.outputBuffer as THREE.WebGLRenderTarget & {
        resolveDepthBuffer?: boolean;
      };
      if ("resolveDepthBuffer" in inputBuf) inputBuf.resolveDepthBuffer = false;
      if ("resolveDepthBuffer" in outputBuf) outputBuf.resolveDepthBuffer = false;

      // Keep composer buffer locked to dynamic DPR changes (prevents blurry upscaling)
      if (
        comp.inputBuffer.width !== gl.domElement.width ||
        comp.inputBuffer.height !== gl.domElement.height
      ) {
        comp.setSize(size.width, size.height, false);
      }
    }

    const timer = gpuTimerRef.current;
    if (timer) {
      timer.poll();
      const now = performance.now();
      if (now >= lastMeasureAtRef.current + 250 && timer.begin()) {
        lastMeasureAtRef.current = now;
        measuringRef.current = true;
      }
    }
  }, -10);

  // Post-render pass (priority 2, runs strictly after EffectComposer's priority 1 in the SAME frame)
  useFrame(() => {
    const timer = gpuTimerRef.current;
    const dyn = dynResRef.current;
    if (timer && measuringRef.current) {
      measuringRef.current = false;
      timer.end((ms) => {
        gpuSamplesRef.current.push({ at: performance.now(), ms });
      });
    }

    if (!dyn) return;
    const now = performance.now();
    if (now >= lastEvalAtRef.current + 500) {
      lastEvalAtRef.current = now;
      const samples = gpuSamplesRef.current;
      while (samples.length && samples[0]!.at < now - 2000) samples.shift();
      if (samples.length >= 4) {
        const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
        const p95 = sorted[Math.ceil((sorted.length - 1) * 0.95)] ?? 0;
        const step = dyn.update(p95, 16.67, now);
        if (step.changed) {
          gl.setPixelRatio(step.scale);
          onScaleChange(step.scale);
          samples.length = 0;
        }
      }
    }
  }, 2);

  useLayoutEffect(() => {
    if (!bloomInstance) return;
    return halfResolutionBloom(bloomInstance as unknown as MipmapBloom);
  }, [bloomInstance]);

  const displayDpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
  const pixels = Math.round(size.width * renderDpr) * Math.round(size.height * renderDpr);
  const multisampling = sceneMultisampling(
    pixels,
    gl.capabilities.maxSamples,
    renderDpr,
    displayDpr
  );

  return (
    <EffectComposer ref={composerRef} multisampling={multisampling}>
      <Bloom
        ref={bloomRef}
        levels={HALF_RESOLUTION_BLOOM_LEVELS}
        intensity={0.92}
        luminanceThreshold={0.74}
        luminanceSmoothing={0.38}
        mipmapBlur
      />
      <Noise opacity={0.04} blendFunction={BlendFunction.OVERLAY} />
      <Vignette eskil={false} offset={0.22} darkness={0.72} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
}
