import * as THREE from "three";

/**
 * Core graphics engine utilities adapted from kewl's WebGL2 / R3F engine:
 * - Half-resolution 7-level mipmap Bloom (~75% lower Bloom pixel cost, identical glow reach)
 * - Hardware GPU frame-work timer (EXT_disjoint_timer_query_webgl2)
 * - Dynamic Resolution Scaler (smoothly lowers DPR on slow GPUs to hold 60fps+)
 * - MSAA & DPR pixel-budget calculator with software-GL detection
 * - World-space wet asphalt & puddle reflection shader patch (applyWetSurface)
 * - Resilient WebGL2 renderer creation with fallback powerPreference
 */

/* ==================== 1. HALF-RESOLUTION MIPMAP BLOOM ==================== */

export type MipmapBloom = {
  setSize(width: number, height: number): void;
  resolution: { baseWidth: number; baseHeight: number };
  luminancePass: { resolution: { scale: number } };
  mipmapBlurPass: { setSize(width: number, height: number): void; levels: number };
};

export const HALF_RESOLUTION_BLOOM_LEVELS = 7;

/**
 * Moves postprocessing's luminance threshold & mipmap blur chain to half resolution
 * (14 passes / ~0.42 frames of pixels instead of 16 passes / ~1.67 frames) while keeping
 * the exact same coarsest blur radius. Returns a cleanup undo function.
 */
export function halfResolutionBloom(effect: MipmapBloom) {
  const origSetSize = effect.setSize;
  effect.setSize = function (width: number, height: number) {
    origSetSize.call(this, width, height);
    effect.mipmapBlurPass.setSize(
      Math.max(1, Math.round(width / 2)),
      Math.max(1, Math.round(height / 2))
    );
  };
  effect.luminancePass.resolution.scale = 0.5;
  const { baseWidth, baseHeight } = effect.resolution;
  if (baseWidth > 0 && baseHeight > 0) effect.setSize(baseWidth, baseHeight);
  return () => {
    effect.setSize = origSetSize;
    effect.luminancePass.resolution.scale = 1;
    const { baseWidth: w, baseHeight: h } = effect.resolution;
    if (w > 0 && h > 0) effect.setSize(w, h);
  };
}

/* ==================== 2. RESOLUTION & MSAA PIXEL BUDGETS ==================== */

export const HIGH_DENSITY_CAP = 2.0;
const MSAA_SAMPLE_BUDGET = 16_000_000;

export function resolutionBounds(
  lite: boolean,
  width: number,
  height: number,
  density: number,
  software: boolean
) {
  const native = Math.max(1, Math.min(density, HIGH_DENSITY_CAP));
  const requested = lite ? 0.85 : software ? 1 : native;
  const max = Math.min(requested, Math.sqrt(9_000_000 / Math.max(1, width * height)));
  return { min: Math.min(0.65, max), max };
}

export function sceneMultisampling(
  pixels: number,
  maxSamples: number,
  density = 1,
  display = 1
) {
  const wanted =
    density >= 1.75 ? 0 : display >= 2 || pixels * 4 > MSAA_SAMPLE_BUDGET ? 2 : 4;
  return Math.max(0, Math.min(wanted, maxSamples));
}

/* ==================== 3. HARDWARE GPU WORK TIMER ==================== */

export class GpuWorkTimer {
  private extension: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private pending: { query: WebGLQuery; done: (ms: number) => void }[] = [];
  private active: WebGLQuery | null = null;

  constructor(private gl: WebGL2RenderingContext) {
    this.restore();
    gl.canvas.addEventListener("webglcontextlost", this.lose);
    gl.canvas.addEventListener("webglcontextrestored", this.restore);
  }

  private lose = () => {
    this.extension = null;
    this.pending = [];
    this.active = null;
  };

  private restore = () => {
    const ext: unknown = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
    if (
      ext &&
      typeof ext === "object" &&
      "TIME_ELAPSED_EXT" in ext &&
      "GPU_DISJOINT_EXT" in ext &&
      typeof (ext as { TIME_ELAPSED_EXT: unknown }).TIME_ELAPSED_EXT === "number" &&
      typeof (ext as { GPU_DISJOINT_EXT: unknown }).GPU_DISJOINT_EXT === "number"
    ) {
      this.extension = {
        TIME_ELAPSED_EXT: (ext as { TIME_ELAPSED_EXT: number }).TIME_ELAPSED_EXT,
        GPU_DISJOINT_EXT: (ext as { GPU_DISJOINT_EXT: number }).GPU_DISJOINT_EXT,
      };
    }
  };

  poll() {
    if (!this.extension || this.pending.length === 0) return;
    const disjoint = this.gl.getParameter(this.extension.GPU_DISJOINT_EXT);
    while (this.pending.length) {
      const item = this.pending[0]!;
      if (
        !disjoint &&
        !this.gl.getQueryParameter(item.query, this.gl.QUERY_RESULT_AVAILABLE)
      ) {
        break;
      }
      if (!disjoint) {
        item.done(Number(this.gl.getQueryParameter(item.query, this.gl.QUERY_RESULT)) / 1e6);
      }
      this.gl.deleteQuery(item.query);
      this.pending.shift();
    }
  }

  begin() {
    if (
      !this.extension ||
      this.pending.length >= 8 ||
      this.active ||
      this.gl.getQuery(this.extension.TIME_ELAPSED_EXT, this.gl.CURRENT_QUERY)
    ) {
      return false;
    }
    this.active = this.gl.createQuery();
    if (!this.active) return false;
    this.gl.beginQuery(this.extension.TIME_ELAPSED_EXT, this.active);
    return true;
  }

  end(done: (ms: number) => void) {
    if (!this.active || !this.extension) return;
    this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);
    this.pending.push({ query: this.active, done });
    this.active = null;
  }

  dispose() {
    this.gl.canvas.removeEventListener("webglcontextlost", this.lose);
    this.gl.canvas.removeEventListener("webglcontextrestored", this.restore);
    if (this.active && this.extension) {
      this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);
      this.gl.deleteQuery(this.active);
      this.active = null;
    }
    this.pending.forEach((item) => this.gl.deleteQuery(item.query));
    this.lose();
  }
}

/* ==================== 4. DYNAMIC RESOLUTION SCALER ==================== */

const SCALE_GRID = 0.05;
const snapDown = (v: number) => Math.floor(v / SCALE_GRID + 1e-6) * SCALE_GRID;

export function dynamicResolutionFloor(max: number) {
  return Math.min(max, Math.max(0.6, +(max * 0.65).toFixed(3)));
}

export class DynamicResolution {
  scale: number;
  private over = 0;
  private under = 0;
  private holdUntil = 0;

  constructor(
    readonly max: number,
    readonly min = dynamicResolutionFloor(max),
    private enabled = true
  ) {
    this.scale = max;
  }

  update(gpuMs: number | null, budgetMs: number, now: number) {
    if (
      !this.enabled ||
      gpuMs === null ||
      !(budgetMs > 0) ||
      this.min >= this.max ||
      now < this.holdUntil
    ) {
      return { scale: this.scale, changed: false };
    }
    if (gpuMs > budgetMs * 0.9) {
      this.over++;
      this.under = 0;
    } else {
      this.over = 0;
      const up = Math.min(this.max, snapDown(this.scale + 0.1 + 1e-9));
      this.under =
        up > this.scale && gpuMs * (up / this.scale) ** 2 < budgetMs * 0.75
          ? this.under + 1
          : 0;
    }
    let next = this.scale;
    if (this.over >= 2) {
      next = Math.max(
        this.min,
        Math.min(this.scale - SCALE_GRID, snapDown(this.scale * Math.sqrt((0.8 * budgetMs) / gpuMs)))
      );
    } else if (this.under >= 6) {
      next = Math.min(this.max, snapDown(this.scale + 0.1 + 1e-9));
    }
    if (Math.abs(next - this.scale) < 1e-6) return { scale: this.scale, changed: false };
    this.scale = +next.toFixed(3);
    this.over = 0;
    this.under = 0;
    this.holdUntil = now + 1000;
    return { scale: this.scale, changed: true };
  }
}

/* ==================== 5. WORLD-SPACE WET SURFACE & PUDDLE SHADER ==================== */

export const WET_UNIFORMS = {
  uWet: { value: 0.78 },
  uWetRain: { value: 0.18 },
  uWetTime: { value: 0 },
  uWetZenith: { value: new THREE.Color("#141112") },
  uWetHorizon: { value: new THREE.Color("#2b2320") },
};

export type WetSurfaceOptions = {
  porosity?: number;
  puddles?: boolean;
};

const WET_VERTEX_DECL = /* glsl */ `
varying vec3 vWetWorld;
varying vec3 vWetNormal;
`;

const WET_VERTEX_BODY = /* glsl */ `
#include <project_vertex>
{
  vec4 wetPosition = vec4(transformed, 1.0);
  vec3 wetNormal = objectNormal;
  #ifdef USE_INSTANCING
  wetPosition = instanceMatrix * wetPosition;
  wetNormal = mat3(instanceMatrix) * wetNormal;
  #endif
  vWetWorld = (modelMatrix * wetPosition).xyz;
  vWetNormal = normalize(mat3(modelMatrix) * wetNormal);
}
`;

const WET_FRAG_DECL = /* glsl */ `
uniform float uWet, uWetRain, uWetTime, uWetPorosity;
uniform vec3 uWetZenith, uWetHorizon;
varying vec3 vWetWorld;
varying vec3 vWetNormal;
float wetHash(vec2 p) {
  p = fract(p * vec2(0.1031, 0.1030));
  p += dot(p, p.yx + 33.33);
  return fract((p.x + p.y) * p.x);
}
float wetNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(wetHash(i), wetHash(i + vec2(1.0, 0.0)), u.x),
    mix(wetHash(i + vec2(0.0, 1.0)), wetHash(i + vec2(1.0)), u.x),
    u.y
  );
}
`;

const WET_FRAG_SURFACE = /* glsl */ `
#include <roughnessmap_fragment>
float wetUp = smoothstep(0.6, 0.95, normalize(vWetNormal).y);
float wetAmount = uWet * mix(0.6, 1.0, wetUp);
float wetPuddle = 0.0;
#ifdef WET_PUDDLES
// Organic rainwater puddles pooling in low spots along the nocturnal highway
float wetField = wetNoise(vWetWorld.xz * 0.24) * 0.58 + wetNoise(vWetWorld.xz * 0.95) * 0.30 + wetNoise(vWetWorld.xz * 3.1) * 0.12;
wetPuddle = smoothstep(0.92 - uWet * 0.32, 1.00 - uWet * 0.32, wetField) * wetUp;
#endif
diffuseColor.rgb *= mix(1.0, 0.62, wetAmount * uWetPorosity);
diffuseColor.rgb *= mix(1.0, 0.74, wetPuddle);
roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.38), wetAmount);
roughnessFactor = mix(roughnessFactor, 0.05, wetPuddle);
`;

const WET_FRAG_REFLECTION = /* glsl */ `
#if defined(WET_PUDDLES) && !defined(USE_ENVMAP)
if (wetPuddle > 0.0) {
  vec3 wetView = normalize(vWetWorld - cameraPosition);
  vec2 ripple = vec2(wetNoise(vWetWorld.xz * 4.5 + uWetTime * 1.1), wetNoise(vWetWorld.zx * 4.5 - uWetTime * 0.9)) - 0.5;
  vec3 wetNormalUp = normalize(vec3(ripple.x * 0.05 * uWetRain, 1.0, ripple.y * 0.05 * uWetRain));
  vec3 wetRay = reflect(wetView, wetNormalUp);
  float wetFresnel = 0.03 + 0.97 * pow(1.0 - max(dot(-wetView, wetNormalUp), 0.0), 4.5);
  vec3 wetSky = mix(uWetHorizon, uWetZenith, pow(max(wetRay.y, 0.0), 0.55));
  reflectedLight.indirectSpecular += wetSky * wetFresnel * wetPuddle * 1.35;
}
#endif
#include <aomap_fragment>
`;

/** Patches a MeshStandardMaterial / MeshPhysicalMaterial with world-space wet puddles & sky Fresnel reflections. */
export function applyWetSurface(
  material: THREE.MeshStandardMaterial,
  options: WetSurfaceOptions = {}
) {
  if (material.userData.wetSurface) return;
  material.userData.wetSurface = true;
  const porosity = { value: options.porosity ?? 0.65 };
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const key = `snooty-wet-1${options.puddles ? "-puddles" : ""}`;

  material.onBeforeCompile = function (shader, renderer) {
    prevCompile.call(this, shader, renderer);
    Object.assign(shader.uniforms, WET_UNIFORMS, { uWetPorosity: porosity });
    shader.vertexShader =
      WET_VERTEX_DECL + shader.vertexShader.replace("#include <project_vertex>", WET_VERTEX_BODY);
    shader.fragmentShader =
      (options.puddles ? "#define WET_PUDDLES\n" : "") +
      WET_FRAG_DECL +
      shader.fragmentShader
        .replace("#include <roughnessmap_fragment>", WET_FRAG_SURFACE)
        .replace("#include <aomap_fragment>", WET_FRAG_REFLECTION);
  };
  material.customProgramCacheKey = function () {
    return `${prevKey.call(this)}|${key}`;
  };
  material.needsUpdate = true;
}

/* ==================== 6. RESILIENT WEBGL2 RENDERER FACTORY ==================== */

export function createSnootyRenderer(defaultProps: THREE.WebGLRendererParameters) {
  const canvas = defaultProps.canvas;
  const powerPreference = defaultProps.powerPreference ?? "high-performance";

  if (typeof HTMLCanvasElement !== "undefined" && canvas instanceof HTMLCanvasElement) {
    const attrs: WebGLContextAttributes = {
      alpha: false,
      depth: true,
      stencil: false,
      antialias: Boolean(defaultProps.antialias),
      powerPreference,
      failIfMajorPerformanceCaveat: false,
    };
    let ctx = canvas.getContext("webgl2", attrs);
    if (!ctx && powerPreference === "high-performance") {
      ctx = canvas.getContext("webgl2", { ...attrs, powerPreference: "default" });
    }
    if (ctx) {
      const renderer = new THREE.WebGLRenderer({
        ...defaultProps,
        canvas,
        context: ctx,
      });
      renderer.toneMapping = THREE.AgXToneMapping;
      renderer.toneMappingExposure = 1.05;
      return renderer;
    }
  }

  const renderer = new THREE.WebGLRenderer(defaultProps);
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = 1.05;
  return renderer;
}
