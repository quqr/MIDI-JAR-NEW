import { PerformanceMonitor } from "./PerformanceMonitor";
import { Ticker, UPDATE_PRIORITY } from "pixi.js";
export interface PhaseTimings {
  playback: number;
  background: number;
  noteBlockUpdate: number;
  noteBlockRender: number;
  keyboard: number;
  fluid: number;
}
export interface IRenderPipeline {
  advancePlayback(): void;
  renderBackground(now: number): void;
  updateNoteBlocks(dtSec: number): void;
  renderNoteBlocks(): void;
  renderKeyboard(): void;
  shouldUpdateFluid(): boolean;
  updateFluidAndSplats(): void;
  renderFrame(): void;
  logPerformance(
    now: number,
    totalMs: number,
    timings: PhaseTimings,
    fps: number,
  ): void;
}
export type RenderLoopCallbacks = IRenderPipeline;
export class RenderLoop {
  private ticker: Ticker;
  private fluidFrameCount = 0;
  private lastPerfLog = 0;
  private readonly FLUID_SKIP_FRAMES = 1; // 每隔1帧更新流体，即30fps
  private perfMonitor: PerformanceMonitor;
  private callbacks: IRenderPipeline;
  constructor(callbacks: IRenderPipeline, perfMonitor: PerformanceMonitor) {
    this.callbacks = callbacks;
    this.perfMonitor = perfMonitor;
    this.ticker = new Ticker();
    this.ticker.autoStart = false;
    this.ticker.maxFPS = 0;
    this.ticker.add(
      (ticker) => {
        const dt = ticker.deltaMS;
        this.perfMonitor.recordFrame(dt);
        const t0 = performance.now();
        this.callbacks.advancePlayback();
        const tPlayback = performance.now();
        this.callbacks.renderBackground(performance.now());
        const tBg = performance.now();
        this.callbacks.updateNoteBlocks(dt / 1000);
        const tNbUpdate = performance.now();
        this.callbacks.renderNoteBlocks();
        const tNbRender = performance.now();
        this.callbacks.renderKeyboard();
        const tKb = performance.now();
        this.fluidFrameCount++;
        let tFluid = 0;
        if (
          this.callbacks.shouldUpdateFluid() &&
          this.fluidFrameCount > this.FLUID_SKIP_FRAMES
        ) {
          const tf0 = performance.now();
          this.callbacks.updateFluidAndSplats();
          tFluid = performance.now() - tf0;
          this.fluidFrameCount = 0;
        }
        this.callbacks.renderFrame();
        const now = performance.now();
        if (now - this.lastPerfLog > 1000) {
          this.lastPerfLog = now;
          const total = performance.now() - t0;
          this.callbacks.logPerformance(
            now,
            total,
            {
              playback: tPlayback - t0,
              background: tBg - tPlayback,
              noteBlockUpdate: tNbUpdate - tBg,
              noteBlockRender: tNbRender - tNbUpdate,
              keyboard: tKb - tNbRender,
              fluid: tFluid,
            },
            this.perfMonitor.getFps(),
          );
        }
      },
      null,
      UPDATE_PRIORITY.HIGH,
    );
  }
  get isRunning(): boolean {
    return this.ticker.started;
  }
  start(): void {
    this.fluidFrameCount = 0;
    this.lastPerfLog = 0;
    this.ticker.start();
  }
  stop(): void {
    this.ticker.stop();
  }
  destroy(): void {
    this.ticker.stop();
    this.ticker.destroy();
  }
}
