import { Geometry, GlProgram, Mesh, Shader, UniformGroup } from "pixi.js";
import type { Container } from "pixi.js";
import { colord } from "colord";
import { getDaisyUIColor } from "@/helpers/color";
import type { GalaxyConfig } from "../types";
const VERT = /* glsl */ `
attribute vec2 uv;
attribute vec2 position;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;
const FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uResolution;
uniform vec2 uFocal;
uniform vec2 uRotation;
uniform float uStarSpeed;
uniform float uDensity;
uniform float uHueShift;
uniform float uSpeed;
uniform vec2 uMouse;
uniform float uGlowIntensity;
uniform float uSaturation;
uniform float uMouseRepulsion;
uniform float uTwinkleIntensity;
uniform float uRotationSpeed;
uniform float uRepulsionStrength;
uniform float uMouseActiveFactor;
uniform float uAutoCenterRepulsion;
uniform float uTransparent;
uniform float uLightMode;
varying vec2 vUv;
#define NUM_LAYER 4.0
#define STAR_COLOR_CUTOFF 0.2
#define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
#define PERIOD 3.0
float Hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float tri(float x) {
  return abs(fract(x) * 2.0 - 1.0);
}
float tris(float x) {
  float t = fract(x);
  return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0));
}
float trisn(float x) {
  float t = fract(x);
  return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0;
}
vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}
float Star(vec2 uv, float flare) {
  float d = length(uv);
  float m = (0.05 * uGlowIntensity) / d;
  float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * flare * uGlowIntensity;
  uv *= MAT45;
  rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
  m += rays * 0.3 * flare * uGlowIntensity;
  m *= smoothstep(1.0, 0.2, d);
  return m;
}
vec3 StarLayer(vec2 uv) {
  vec3 col = vec3(0.0);
  vec2 gv = fract(uv) - 0.5;
  vec2 id = floor(uv);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 offset = vec2(float(x), float(y));
      vec2 si = id + vec2(float(x), float(y));
      float seed = Hash21(si);
      float size = fract(seed * 345.32);
      float glossLocal = tri(uStarSpeed / (PERIOD * seed + 1.0));
      float flareSize = smoothstep(0.9, 1.0, size) * glossLocal;
      float red = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 1.0)) + STAR_COLOR_CUTOFF;
      float blu = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 3.0)) + STAR_COLOR_CUTOFF;
      float grn = min(red, blu) * seed;
      vec3 base = vec3(red, grn, blu);
      float hue = atan(base.g - base.r, base.b - base.r) / (2.0 * 3.14159) + 0.5;
      hue = fract(hue + uHueShift / 360.0);
      float sat = length(base - vec3(dot(base, vec3(0.299, 0.587, 0.114)))) * uSaturation;
      float val = max(max(base.r, base.g), base.b);
      base = hsv2rgb(vec3(hue, sat, val));
      vec2 pad = vec2(tris(seed * 34.0 + uTime * uSpeed / 10.0), tris(seed * 38.0 + uTime * uSpeed / 30.0)) - 0.5;
      float star = Star(gv - offset - pad, flareSize);
      vec3 color = base;
      float twinkle = trisn(uTime * uSpeed + seed * 6.2831) * 0.5 + 1.0;
      twinkle = mix(1.0, twinkle, uTwinkleIntensity);
      star *= twinkle;
      col += star * size * color;
    }
  }
  return col;
}
void main() {
  vec2 focalPx = uFocal * uResolution.xy;
  vec2 uv = (vUv * uResolution.xy - focalPx) / uResolution.y;
  vec2 mouseNorm = uMouse - vec2(0.5);
  if (uAutoCenterRepulsion > 0.5) {
    vec2 centerUV = vec2(0.0, 0.0);
    float centerDist = length(uv - centerUV);
    vec2 repulsion = normalize(uv - centerUV) * (uAutoCenterRepulsion / (centerDist + 0.1));
    uv += repulsion * 0.05;
  } else if (uMouseRepulsion > 0.5) {
    vec2 mousePosUV = (uMouse * uResolution.xy - focalPx) / uResolution.y;
    float mouseDist = length(uv - mousePosUV);
    vec2 repulsion = normalize(uv - mousePosUV) * (uRepulsionStrength / (mouseDist + 0.1));
    uv += repulsion * 0.05 * uMouseActiveFactor;
  } else {
    vec2 mouseOffset = mouseNorm * 0.1 * uMouseActiveFactor;
    uv += mouseOffset;
  }
  float autoRotAngle = uTime * uRotationSpeed;
  mat2 autoRot = mat2(cos(autoRotAngle), -sin(autoRotAngle), sin(autoRotAngle), cos(autoRotAngle));
  uv = autoRot * uv;
  uv = mat2(uRotation.x, -uRotation.y, uRotation.y, uRotation.x) * uv;
  vec3 col = vec3(0.0);
  for (float i = 0.0; i < 1.0; i += 1.0 / NUM_LAYER) {
    float depth = fract(i + uStarSpeed * uSpeed);
    float scale = mix(20.0 * uDensity, 0.5 * uDensity, depth);
    float fade = depth * smoothstep(1.0, 0.9, depth);
    col += StarLayer(uv * scale + i * 453.32) * fade;
  }
  if (uLightMode > 0.5) {
    float energy = max(max(col.r, col.g), col.b);
    float coverage = clamp(smoothstep(0.0, 0.42, energy) * 0.92, 0.0, 0.92);
    vec3 ink = clamp(col * 0.48, 0.0, 0.82);
    gl_FragColor = vec4(mix(vec3(1.0), ink, coverage), 1.0);
  } else if (uTransparent > 0.5) {
    float alpha = length(col);
    alpha = smoothstep(0.0, 0.3, alpha);
    alpha = min(alpha, 1.0);
    gl_FragColor = vec4(col * alpha, alpha);
  } else {
    gl_FragColor = vec4(col, 1.0);
  }
}
`;
export class GalaxyRenderer {
  private mesh: Mesh<Geometry, Shader> | null = null;
  private geometry: Geometry | null = null;
  private uniforms: UniformGroup | null = null;
  private config: GalaxyConfig | null = null;
  private width = 0;
  private height = 0;
  private time = 0;
  private starSpeedAcc = 0;
  private lastTime: number | null = null;
  private themeHue: number | null = null;
  private themeHueFrame = 0;
  private frameCount = 0;
  init(container: Container, config: GalaxyConfig): void {
    this.config = config;
    this.uniforms = new UniformGroup({
      uTime: { value: 0, type: "f32" },
      uResolution: { value: [1, 1, 1], type: "vec3<f32>" },
      uFocal: { value: [0.5, 0.5], type: "vec2<f32>" },
      uRotation: { value: [1, 0], type: "vec2<f32>" },
      uStarSpeed: { value: 0, type: "f32" },
      uDensity: { value: config.density, type: "f32" },
      uHueShift: {
        value: this.resolveHueShift(config),
        type: "f32",
      },
      uSpeed: { value: config.speed, type: "f32" },
      uMouse: { value: [0.5, 0.5], type: "vec2<f32>" },
      uGlowIntensity: { value: config.glowIntensity, type: "f32" },
      uSaturation: { value: config.saturation, type: "f32" },
      uMouseRepulsion: { value: 0, type: "f32" },
      uTwinkleIntensity: { value: 0.3, type: "f32" },
      uRotationSpeed: { value: config.rotationSpeed, type: "f32" },
      uRepulsionStrength: { value: 0, type: "f32" },
      uMouseActiveFactor: { value: 0, type: "f32" },
      uAutoCenterRepulsion: { value: 0, type: "f32" },
      uTransparent: { value: 1, type: "f32" },
      uLightMode: { value: 0, type: "f32" },
    });
    this.geometry = this.buildFullscreenTriangle();
    const shader = new Shader({
      glProgram: GlProgram.from({ vertex: VERT, fragment: FRAG }),
      resources: { uniforms: this.uniforms },
    });
    const mesh = new Mesh({ geometry: this.geometry, shader });
    this.mesh = mesh;
    mesh.blendMode = "normal";
    mesh.renderable = config.enabled;
    container.addChild(mesh);
  }
  resize(width: number, height: number, dpr = 1): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (!this.uniforms) return;
    const pxW = this.width * dpr;
    const pxH = this.height * dpr;
    (this.uniforms.uniforms as Record<string, number[]>).uResolution = [
      pxW,
      pxH,
      pxW / pxH,
    ];
  }
  setConfig(config: GalaxyConfig): void {
    this.config = config;
    if (!this.uniforms) return;
    const u = this.uniforms.uniforms as Record<string, number | number[]>;
    u.uDensity = config.density;
    u.uGlowIntensity = config.glowIntensity;
    u.uSaturation = config.saturation;
    u.uSpeed = config.speed;
    u.uRotationSpeed = config.rotationSpeed;
    u.uHueShift = this.resolveHueShift(config);
    if (this.mesh) this.mesh.renderable = config.enabled;
  }
  render(nowMs: number): void {
    if (!this.uniforms || !this.config || !this.config.enabled) {
      this.lastTime = null;
      return;
    }
    const last = this.lastTime ?? nowMs;
    this.lastTime = nowMs;
    const dtSec = Math.min(0.1, Math.max(0, (nowMs - last) / 1000));
    this.time += dtSec;
    this.starSpeedAcc = (this.time * this.config.starSpeed) / 10.0;
    this.frameCount++;
    if (
      this.config.useThemeColors &&
      this.frameCount - this.themeHueFrame >= 60
    ) {
      this.themeHueFrame = this.frameCount;
      const hue = this.readThemeHue();
      if (hue !== null && hue !== this.themeHue) {
        this.themeHue = hue;
        (this.uniforms.uniforms as Record<string, number>).uHueShift = hue;
      }
    }
    const u = this.uniforms.uniforms as Record<string, number>;
    u.uTime = this.time;
    u.uStarSpeed = this.starSpeedAcc;
  }
  dispose(): void {
    this.mesh?.destroy();
    this.mesh = null;
    this.geometry?.destroy();
    this.geometry = null;
    this.uniforms = null;
    this.config = null;
  }
  private buildFullscreenTriangle(): Geometry {
    const position = new Float32Array([-1, -1, 3, -1, -1, 3]);
    const uv = new Float32Array([0, 0, 2, 0, 0, 2]);
    return new Geometry({
      attributes: {
        position: { buffer: position, format: "float32x2" },
        uv: { buffer: uv, format: "float32x2" },
      },
      indexBuffer: new Uint32Array([0, 1, 2]),
    });
  }
  private resolveHueShift(config: GalaxyConfig): number {
    if (config.useThemeColors) {
      if (this.themeHue === null) this.themeHue = this.readThemeHue();
      return this.themeHue ?? config.hueShift;
    }
    return config.hueShift;
  }
  private readThemeHue(): number | null {
    try {
      const hex = getDaisyUIColor("primary");
      const hue = colord(hex).hue();
      return Number.isFinite(hue) ? hue : null;
    } catch {
      return null;
    }
  }
}
