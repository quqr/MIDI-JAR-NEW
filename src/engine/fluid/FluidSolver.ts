import type { GLExtensions } from "./GLContext";
import type { FBO, DoubleFBO } from "./FramebufferManager";
import type { FluidSimulationConfig } from "./FluidConfig";
import type { SolverStepTimings, TextureSample, RGBColor } from "./types";
import { FluidResources } from "./FluidResources";
import { FluidRenderer } from "./FluidRenderer";
import type { ShaderLibrary } from "./ShaderLibrary";
import {
  PerformanceTracker,
  fluidPerformanceTracker,
  sampleDyeCenter,
} from "./FluidDiagnostics";
import { generateColor, correctRadius } from "./FluidMath";
export type { RGBColor } from "./types";
export class FluidSolver {
  private gl: WebGLRenderingContext;
  private ext: GLExtensions;
  private config: FluidSimulationConfig;
  private shaders: ShaderLibrary;
  private resources: FluidResources;
  private renderer: FluidRenderer;
  private tracker: PerformanceTracker;
  constructor(
    gl: WebGLRenderingContext,
    ext: GLExtensions,
    blit: (target: FBO | null, clear?: boolean) => void,
    shaders: ShaderLibrary,
    config: FluidSimulationConfig,
  ) {
    this.gl = gl;
    this.ext = ext;
    this.config = config;
    this.shaders = shaders;
    this.resources = new FluidResources(gl, ext, blit, shaders.copy, config);
    this.renderer = new FluidRenderer(blit);
    this.tracker = fluidPerformanceTracker;
  }
  initFramebuffers() {
    this.resources.allocate();
  }
  resize() {
    this.resources.resize();
  }
  destroy() {
    this.resources.release();
  }
  updateConfig(config: FluidSimulationConfig) {
    this.config = config;
    this.resources.updateConfig(config);
  }
  getDyeDouble(): DoubleFBO | null {
    return this.resources.dye;
  }
  getLastStepTimings(): SolverStepTimings {
    return this.tracker.getTimings();
  }
  sampleDyeCenter(): TextureSample {
    return sampleDyeCenter(this.gl, this.resources.dye);
  }
  step(dt: number) {
    if (!this.resources.ready()) return;
    this.gl.disable(this.gl.BLEND);
    this.tracker.resetStep();
    this.computeCurl();
    this.applyVorticity(dt);
    this.computeDivergence();
    this.clearPressure();
    this.solvePressure();
    this.subtractGradient();
    this.advectVelocity(dt);
    this.advectDye();
    this.tracker.finishStep();
  }
  private computeCurl(): void {
    const curl = this.resources.curl!;
    const velocity = this.resources.velocity!;
    const ms = this.renderer.executePass(this.shaders.curl, curl, (u) => {
      this.gl.uniform2f(u.texelSize, velocity.texelSizeX, velocity.texelSizeY);
      this.gl.uniform1i(u.uVelocity, velocity.read.attach(0));
    });
    this.tracker.record("curl", ms);
  }
  private applyVorticity(dt: number): void {
    const velocity = this.resources.velocity!;
    const curl = this.resources.curl!;
    const ms = this.renderer.executePass(
      this.shaders.vorticity,
      velocity.write,
      (u) => {
        this.gl.uniform2f(
          u.texelSize,
          velocity.texelSizeX,
          velocity.texelSizeY,
        );
        this.gl.uniform1i(u.uVelocity, velocity.read.attach(0));
        this.gl.uniform1i(u.uCurl, curl.attach(1));
        this.gl.uniform1f(u.curl, this.config.CURL);
        this.gl.uniform1f(u.dt, dt);
      },
    );
    velocity.swap();
    this.tracker.record("vorticity", ms);
  }
  private computeDivergence(): void {
    const divergence = this.resources.divergence!;
    const velocity = this.resources.velocity!;
    const ms = this.renderer.executePass(
      this.shaders.divergence,
      divergence,
      (u) => {
        this.gl.uniform2f(
          u.texelSize,
          velocity.texelSizeX,
          velocity.texelSizeY,
        );
        this.gl.uniform1i(u.uVelocity, velocity.read.attach(0));
      },
    );
    this.tracker.record("divergence", ms);
  }
  private clearPressure(): void {
    const pressure = this.resources.pressure!;
    const ms = this.renderer.executePass(
      this.shaders.clear,
      pressure.write,
      (u) => {
        this.gl.uniform1i(u.uTexture, pressure.read.attach(0));
        this.gl.uniform1f(u.value, this.config.PRESSURE);
      },
    );
    pressure.swap();
    this.tracker.record("clearPressure", ms);
  }
  private solvePressure(): void {
    const pressure = this.resources.pressure!;
    const divergence = this.resources.divergence!;
    const velocity = this.resources.velocity!;
    const t0 = performance.now();
    this.renderer.bind(this.shaders.pressure);
    this.gl.uniform2f(
      this.shaders.pressure.uniforms.texelSize,
      velocity.texelSizeX,
      velocity.texelSizeY,
    );
    this.gl.uniform1i(
      this.shaders.pressure.uniforms.uDivergence,
      divergence.attach(0),
    );
    for (let i = 0; i < this.config.PRESSURE_ITERATIONS; i++) {
      this.gl.uniform1i(
        this.shaders.pressure.uniforms.uPressure,
        pressure.read.attach(1),
      );
      this.renderer.drawTo(pressure.write);
      pressure.swap();
    }
    this.tracker.record("pressure", performance.now() - t0);
  }
  private subtractGradient(): void {
    const velocity = this.resources.velocity!;
    const pressure = this.resources.pressure!;
    const ms = this.renderer.executePass(
      this.shaders.gradientSubtract,
      velocity.write,
      (u) => {
        this.gl.uniform2f(
          u.texelSize,
          velocity.texelSizeX,
          velocity.texelSizeY,
        );
        this.gl.uniform1i(u.uPressure, pressure.read.attach(0));
        this.gl.uniform1i(u.uVelocity, velocity.read.attach(1));
      },
    );
    velocity.swap();
    this.tracker.record("gradientSubtract", ms);
  }
  private advectVelocity(dt: number): void {
    const velocity = this.resources.velocity!;
    const ms = this.renderer.executePass(
      this.shaders.advection,
      velocity.write,
      (u) => {
        this.gl.uniform2f(
          u.texelSize,
          velocity.texelSizeX,
          velocity.texelSizeY,
        );
        if (!this.ext.supportLinearFiltering) {
          this.gl.uniform2f(
            u.dyeTexelSize,
            velocity.texelSizeX,
            velocity.texelSizeY,
          );
        }
        const velocityId = velocity.read.attach(0);
        this.gl.uniform1i(u.uVelocity, velocityId);
        this.gl.uniform1i(u.uSource, velocityId);
        this.gl.uniform1f(u.dt, dt);
        this.gl.uniform1f(u.dissipation, this.config.VELOCITY_DISSIPATION);
      },
    );
    velocity.swap();
    this.tracker.record("advectVelocity", ms);
  }
  private advectDye(): void {
    const velocity = this.resources.velocity!;
    const dye = this.resources.dye!;
    const ms = this.renderer.executePass(
      this.shaders.advection,
      dye.write,
      (u) => {
        if (!this.ext.supportLinearFiltering) {
          this.gl.uniform2f(u.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
        }
        this.gl.uniform1i(u.uVelocity, velocity.read.attach(0));
        this.gl.uniform1i(u.uSource, dye.read.attach(1));
        this.gl.uniform1f(u.dissipation, this.config.DENSITY_DISSIPATION);
      },
    );
    dye.swap();
    this.tracker.record("advectDye", ms);
  }
  splat(x: number, y: number, dx: number, dy: number, color: RGBColor) {
    const { velocity, dye } = this.resources;
    if (!dye || !velocity) return;
    x = Math.max(0, Math.min(1, x));
    y = Math.max(0, Math.min(1, y));
    const aspectRatio =
      this.gl.drawingBufferWidth / this.gl.drawingBufferHeight;
    const radius = Math.max(
      10e-6,
      correctRadius(this.config.SPLAT_RADIUS, aspectRatio),
    );
    this.renderer.executePass(this.shaders.splat, velocity.write, (u) => {
      this.gl.uniform1i(u.uTarget, velocity.read.attach(0));
      this.gl.uniform1f(u.aspectRatio, aspectRatio);
      this.gl.uniform2f(u.point, x, y);
      this.gl.uniform3f(u.color, dx, dy, 0.0);
      this.gl.uniform1f(u.radius, radius);
    });
    velocity.swap();
    this.renderer.executePass(this.shaders.splat, dye.write, (u) => {
      this.gl.uniform1i(u.uTarget, dye.read.attach(0));
      this.gl.uniform3f(u.color, color.r, color.g, color.b);
    });
    dye.swap();
  }
  multipleSplats(amount: number) {
    for (let i = 0; i < amount; i++) {
      const color = generateColor();
      color.r *= 10.0;
      color.g *= 10.0;
      color.b *= 10.0;
      const x = Math.random();
      const y = Math.random();
      const dx = 1000 * (Math.random() - 0.5);
      const dy = 1000 * (Math.random() - 0.5);
      this.splat(x, y, dx, dy, color);
    }
  }
}
