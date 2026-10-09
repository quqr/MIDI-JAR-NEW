import type { WaterfallPianoSettings } from "../types";
import { Application, Container } from "pixi.js";
import { KeyboardRenderer } from "./KeyboardRenderer";
import { NoteBlockSystem, type NoteBlockMode } from "./NoteBlockSystem";
import { BackgroundRenderer } from "./BackgroundRenderer";
import { PerformanceMonitor } from "./PerformanceMonitor";
import {
  RenderLoop,
  type PhaseTimings,
  type IRenderPipeline,
} from "./RenderLoop";
import { InteractionController } from "./InteractionController";
import { VisualEffectsManager } from "./VisualEffectsManager";
import { calculateLayout } from "./LayoutCalculator";
import type { ISoundEngine } from "../audio/ISoundEngine";
import { createLogger } from "@/utils/logger";
import { waterfallPianoEvents } from "../events";
const logger = createLogger("WaterfallEngine");
export interface WaterfallLayers {
  background: Container;
  fluid: Container;
  waterfall: Container;
  keyboard: Container;
}
export class WaterfallEngine implements IRenderPipeline {
  private app: Application | null = null;
  private layers: WaterfallLayers | null = null;
  private settings: WaterfallPianoSettings | null = null;
  private keyboardRenderer = new KeyboardRenderer();
  private noteBlockSystem = new NoteBlockSystem();
  private backgroundRenderer = new BackgroundRenderer();
  private perfMonitor = new PerformanceMonitor();
  private soundEngine: ISoundEngine | null = null;
  private renderLoop: RenderLoop | null = null;
  private interaction: InteractionController | null = null;
  private visualEffects: VisualEffectsManager | null = null;
  private width = 0;
  private height = 0;
  private keyboardHeight = 0;
  private dpr = 1;
  private prevKeyboardJson = "";
  private prevKeyboardHeightRatio: number | null = null;
  frameCallback: (() => void) | null = null;
  private cleanupTasks: Map<string, () => void | Promise<void>> = new Map();
  private disposed = false;
  registerCleanup(name: string, task: () => void | Promise<void>): void {
    this.cleanupTasks.set(name, task);
  }
  init(
    app: Application,
    layers: WaterfallLayers,
    settings: WaterfallPianoSettings,
    fluidCanvas?: HTMLCanvasElement,
  ): void {
    try {
      this.app = app;
      this.layers = layers;
      this.settings = settings;
      this.keyboardRenderer.init(
        layers.keyboard,
        app.renderer,
        settings.keyboard,
      );
      this.noteBlockSystem.init(
        layers.waterfall,
        settings.particles,
        settings.aura,
      );
      this.backgroundRenderer.init(layers.background, settings.background);
      this.noteBlockSystem.onNoteTrigger.add((args) =>
        this.onSynthesiaTrigger(args.midi, args.velocity),
      );
      this.noteBlockSystem.onNoteEnd.add((args) =>
        this.onSynthesiaEnd(args.midi),
      );
      this.visualEffects = new VisualEffectsManager({
        keyboardRenderer: this.keyboardRenderer,
        noteBlockSystem: this.noteBlockSystem,
        getLayout: () => ({
          width: this.width,
          height: this.height,
          keyboardHeight: this.keyboardHeight,
        }),
        onFluidActiveChange: (active) =>
          this.backgroundRenderer.setFluidActive(active),
      });
      this.visualEffects.init(settings, fluidCanvas ?? null, layers);
      this.prevKeyboardHeightRatio = settings.keyboard.heightRatio;
      this.interaction = new InteractionController({
        xToMidi: (x, y) => this.keyboardRenderer.xToMidi(x, y),
        onNoteOn: (midi, velocity) => this.triggerNoteOn(midi, velocity),
        onNoteOff: (midi) => this.triggerNoteOff(midi),
      });
      this.interaction.enable(app.canvas);
      app.canvas.addEventListener("pointermove", this.onPointerMove);
      app.canvas.addEventListener("pointerleave", this.onPointerLeave);
      this.renderLoop = new RenderLoop(this, this.perfMonitor);
      this.renderLoop.start();
      this.registerCleanup("noteBlockSystem", () =>
        this.noteBlockSystem.dispose(),
      );
      this.registerCleanup("backgroundRenderer", () =>
        this.backgroundRenderer.dispose(),
      );
      this.registerCleanup("visualEffects", () =>
        this.visualEffects?.dispose(),
      );
      this.registerCleanup("keyboardHighlights", () =>
        this.keyboardRenderer.clearAllHighlights(),
      );
      this.registerCleanup("keyboardRenderer", () =>
        this.keyboardRenderer.dispose(),
      );
    } catch (error) {
      logger.error({ err: error }, "Initialization failed");
      this.dispose();
      throw error;
    }
  }
  private onPointerMove = (e: PointerEvent): void => {
    this.noteBlockSystem.setPointerState(e.offsetX, e.offsetY, true);
  };
  private onPointerLeave = (): void => {
    this.noteBlockSystem.setPointerState(0, 0, false);
  };
  setSoundEngine(engine: ISoundEngine): void {
    this.soundEngine = engine;
  }
  setFluidCanvas(canvas: HTMLCanvasElement | null): void {
    this.visualEffects?.setFluidCanvas(canvas);
  }
  setSustain(enabled: boolean): void {
    this.soundEngine?.setSustain(enabled);
  }
  applySettings(settings: WaterfallPianoSettings): void {
    const oldHeightRatio =
      this.prevKeyboardHeightRatio ?? settings.keyboard.heightRatio;
    this.settings = settings;
    // 设置为就地变更（引用不变），须按内容 diff：仅键盘配置真正变化时
    // 才失效静态键盘层缓存，否则改任一无关参数都会整块重绘键盘
    const kbJson = JSON.stringify(settings.keyboard);
    if (kbJson !== this.prevKeyboardJson) {
      this.keyboardRenderer.setKeyboardConfig(settings.keyboard);
      this.prevKeyboardJson = kbJson;
    }
    this.prevKeyboardHeightRatio = settings.keyboard.heightRatio;
    if (
      settings.keyboard.heightRatio !== oldHeightRatio &&
      this.width > 0 &&
      this.height > 0
    ) {
      this.resize(this.width, this.height);
    }
    this.keyboardRenderer.resize(this.width, this.keyboardHeight, this.dpr);
    this.noteBlockSystem.setParticleConfig(settings.particles);
    this.noteBlockSystem.setAuraConfig(settings.aura);
    this.backgroundRenderer.setBackgroundConfig(settings.background);
    this.visualEffects?.updateConfig(settings);
  }
  setMode(mode: NoteBlockMode): void {
    if (this.noteBlockSystem.getMode() !== mode) {
      this.noteBlockSystem.clearVisualBlocks();
    }
    this.noteBlockSystem.setMode(mode);
  }
  getFPS(): number {
    return this.perfMonitor.getFps();
  }
  stopRenderLoop(): void {
    this.renderLoop?.stop();
  }
  suspendRendering(): void {
    this.renderLoop?.stop();
  }
  resumeRendering(): void {
    if (this.disposed) return;
    this.renderLoop?.start();
  }
  getViewportSize(): { width: number; height: number } {
    return { width: this.width, height: this.height };
  }
  resize(width: number, height: number): void {
    const layout = calculateLayout(this.settings, width, height);
    this.width = layout.width;
    this.height = layout.height;
    this.keyboardHeight = layout.keyboardHeight;
    this.dpr = layout.dpr;
    logger.debug(
      `[DEBUG-kbbug] engine.resize in=${width}x${height} → layout w=${layout.width} h=${layout.height} kbH=${layout.keyboardHeight} wfH=${layout.waterfallHeight} dpr=${layout.dpr}`,
    );
    this.keyboardRenderer.resize(
      layout.width,
      layout.keyboardHeight,
      layout.dpr,
    );
    this.noteBlockSystem.resize(
      layout.width,
      layout.waterfallHeight,
      layout.dpr,
      this.keyboardRenderer,
    );
    this.backgroundRenderer.resize(layout.width, layout.height, layout.dpr);
    if (this.layers) {
      this.layers.keyboard.y = layout.waterfallHeight;
    }
    this.visualEffects?.resize();
  }
  triggerNoteOn(midi: number, velocity: number): void {
    if (!this.settings) return;
    this.soundEngine?.noteOn(midi, velocity);
    if (this.noteBlockSystem.getMode() === "realtime") {
      this.noteBlockSystem.playRealtimeNote(midi, velocity);
    }
    this.keyboardRenderer.highlightNote(midi);
    this.visualEffects?.triggerNoteSplat(midi, velocity);
    waterfallPianoEvents.onNoteOn.internalInvoke({ midi, velocity });
  }
  triggerNoteOff(midi: number): void {
    this.soundEngine?.noteOff(midi);
    if (this.noteBlockSystem.getMode() === "realtime") {
      this.noteBlockSystem.releaseRealtimeNote(midi);
    }
    this.keyboardRenderer.clearHighlight(midi);
    waterfallPianoEvents.onNoteOff.internalInvoke({ midi });
  }
  private onSynthesiaTrigger(midi: number, velocity: number): void {
    this.soundEngine?.noteOn(midi, velocity);
    if (this.noteBlockSystem.getMode() === "realtime") {
      this.noteBlockSystem.playRealtimeNoteFromMidi(midi, velocity);
    }
    this.keyboardRenderer.highlightNote(midi);
    this.visualEffects?.triggerNoteSplat(midi, velocity);
    waterfallPianoEvents.onNoteOn.internalInvoke({ midi, velocity });
  }
  private onSynthesiaEnd(midi: number): void {
    this.soundEngine?.noteOff(midi);
    if (this.noteBlockSystem.getMode() === "realtime") {
      this.noteBlockSystem.releaseRealtimeNoteFromMidi(midi);
    }
    this.keyboardRenderer.clearHighlight(midi);
    waterfallPianoEvents.onNoteOff.internalInvoke({ midi });
  }
  advancePlayback(): void {
    this.frameCallback?.();
  }
  renderBackground(now: number): void {
    this.backgroundRenderer.render(now);
  }
  updateNoteBlocks(dtSec: number): void {
    this.noteBlockSystem.update(dtSec);
  }
  renderNoteBlocks(): void {
    this.noteBlockSystem.render();
  }
  renderKeyboard(): void {
    this.keyboardRenderer.render();
  }
  shouldUpdateFluid(): boolean {
    return this.visualEffects?.isFluidActive() ?? false;
  }
  updateFluidAndSplats(dt?: number): void {
    this.visualEffects?.update(dt);
  }
  renderFrame(): void {
    if (!this.app) return;
    this.app.renderer.render({ container: this.app.stage });
  }
  logPerformance(
    _now: number,
    totalMs: number,
    timings: PhaseTimings,
    fps: number,
  ): void {
    logger.info(
      `[DEBUG-perf] total=${totalMs.toFixed(1)}ms frame=${timings.playback > 0 ? timings.playback.toFixed(1) : "0"}ms bg=${timings.background.toFixed(1)}ms nbUpd=${timings.noteBlockUpdate.toFixed(1)}ms nbRdr=${timings.noteBlockRender.toFixed(1)}ms kb=${timings.keyboard.toFixed(1)}ms fluid=${timings.fluid.toFixed(1)}ms fps=${Math.round(fps)}`,
    );
  }
  get keyboardRendererRef(): KeyboardRenderer {
    return this.keyboardRenderer;
  }
  get noteBlockSystemRef(): NoteBlockSystem {
    return this.noteBlockSystem;
  }
  get backgroundRendererRef(): BackgroundRenderer {
    return this.backgroundRenderer;
  }
  stopAllSounds(): void {
    this.keyboardRenderer.clearAllHighlights();
    this.soundEngine?.allNotesOff();
    if (this.noteBlockSystem.getMode() === "realtime") {
      this.noteBlockSystem.clearNoteBlocks();
    }
  }
  setFluidPaused(paused: boolean): void {
    this.visualEffects?.setPaused(paused);
  }
  clearFluid(): void {
    this.visualEffects?.clear();
  }
  getPerformanceFps(): number {
    return this.perfMonitor.getFps();
  }
  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.renderLoop?.destroy();
    this.renderLoop = null;
    this.interaction?.dispose();
    this.interaction = null;
    if (this.app) {
      this.app.canvas.removeEventListener("pointermove", this.onPointerMove);
      this.app.canvas.removeEventListener("pointerleave", this.onPointerLeave);
    }
    const results = await Promise.allSettled(
      Array.from(this.cleanupTasks.entries()).map(async ([name, task]) => {
        try {
          await task();
          logger.debug(`Cleaned up ${name}`);
        } catch (e) {
          logger.error({ err: e }, `Cleanup ${name} failed`);
          throw e;
        }
      }),
    );
    this.cleanupTasks.clear();
    this.app = null;
    this.layers = null;
    const failed = results.filter((r) => r.status === "rejected");
    if (failed.length > 0) {
      logger.warn(`${failed.length} cleanup tasks failed`);
    }
  }
  isDisposed(): boolean {
    return this.disposed;
  }
  forceRedraw(): void {
    if (this.disposed) return;
    this.backgroundRenderer.render(performance.now());
    this.noteBlockSystem.render();
    this.keyboardRenderer.render();
    logger.debug("Force redraw completed");
  }
}
