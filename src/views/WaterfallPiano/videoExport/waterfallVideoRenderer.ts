import { Container, type Application } from "pixi.js";
import {
  WaterfallEngine,
  type WaterfallLayers,
} from "../engine/WaterfallEngine";
import { createOfflineWaterfallApp } from "../engine/PixiAppFactory";
import type { ScheduledNote, WaterfallPianoSettings } from "../types";
import {
  renderVideoFromFrames,
  type VideoExportHandle,
} from "@/utils/video/encodePipeline";
import {
  videoCanvasSizeForRatio,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
export interface WaterfallVideoExportParams {
  settings: WaterfallPianoSettings;
  notes: ScheduledNote[];
  durationSec: number;
  aspectRatio: number;
  codec: VideoCodecValue;
  shortSide: number;
  fps: number;
}
const FLUID_SKIP_FRAMES = 1;
let exportFluidFrameCount = 0;
function drawExportFrame(
  engine: WaterfallEngine,
  app: Application,
  composite: OffscreenCanvas | HTMLCanvasElement,
  fluidCanvas: HTMLCanvasElement | null,
  fluidOnTop: boolean,
  width: number,
  height: number,
  fps: number,
  tSec: number,
  backgroundColor: string,
): void {
  const compositeCtx = composite.getContext(
    "2d",
  ) as OffscreenCanvasRenderingContext2D | null;
  if (!compositeCtx) throw new Error("无法获取合成画布 2D 上下文");
  const dt = 1 / fps;
  const nb = engine.noteBlockSystemRef;
  nb.setRenderTime(tSec * 1000); // 粒子动画用 transport 时间（确定性）
  nb.setTransportTime(tSec);
  engine.renderBackground(tSec * 1000); // 背景动画用合成时间驱动（逐帧确定）
  nb.update(dt); // 触发/结束事件 → 键盘高亮 + 流体 splat
  nb.render();
  engine.renderKeyboard();
  exportFluidFrameCount++;
  if (engine.shouldUpdateFluid() && exportFluidFrameCount > FLUID_SKIP_FRAMES) {
    engine.updateFluidAndSplats(1 / 60);
    exportFluidFrameCount = 0;
  }
  engine.renderFrame();
  compositeCtx.fillStyle = backgroundColor;
  compositeCtx.fillRect(0, 0, width, height);
  if (fluidCanvas && !fluidOnTop) {
    compositeCtx.drawImage(fluidCanvas, 0, 0, width, height);
  }
  compositeCtx.drawImage(app.canvas, 0, 0, width, height);
  if (fluidCanvas && fluidOnTop) {
    compositeCtx.drawImage(fluidCanvas, 0, 0, width, height);
  }
}
export interface WaterfallVideoExportSession {
  handle: VideoExportHandle;
  init(): Promise<void>;
  dispose(): Promise<void>;
}
export function createWaterfallVideoSession(
  params: WaterfallVideoExportParams,
): WaterfallVideoExportSession {
  const { width, height } = videoCanvasSizeForRatio(
    params.aspectRatio,
    params.shortSide,
  );
  const fps = params.fps;
  const settings = params.settings;
  const fluidEnabled = settings.background.fluidEnabled === true;
  const fluidOnTop = settings.background.fluidLayerPosition === "top";
  let app: Application | null = null;
  let engine: WaterfallEngine | null = null;
  let fluidCanvas: HTMLCanvasElement | null = null;
  let composite: OffscreenCanvas | HTMLCanvasElement | null = null;
  async function init(): Promise<void> {
    composite =
      typeof OffscreenCanvas !== "undefined"
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement("canvas"), { width, height });
    if (fluidEnabled) {
      fluidCanvas = document.createElement("canvas");
      fluidCanvas.width = width;
      fluidCanvas.height = height;
    }
    app = await createOfflineWaterfallApp(width, height, 1);
    const layers: WaterfallLayers = {
      background: new Container(),
      fluid: new Container(),
      waterfall: new Container(),
      keyboard: new Container(),
    };
    layers.background.label = "background";
    layers.fluid.label = "fluid";
    layers.waterfall.label = "waterfall";
    layers.keyboard.label = "keyboard";
    app.stage.addChild(
      layers.background,
      layers.fluid,
      layers.waterfall,
      layers.keyboard,
    );
    engine = new WaterfallEngine();
    engine.init(app, layers, settings, fluidCanvas ?? undefined);
    engine.stopRenderLoop(); // 导出引擎由本模块按帧驱动，Ticker 必须停
    engine.setMode("synthesia");
    engine.noteBlockSystemRef.scheduleSynthesiaNotes(params.notes);
    engine.noteBlockSystemRef.setTransportPlaying(true);
    engine.resize(width, height);
    await engine.backgroundRendererRef.imageSettled;
    exportFluidFrameCount = 0;
  }
  async function dispose(): Promise<void> {
    if (engine) {
      engine.stopAllSounds();
      await engine.dispose();
      engine = null;
    }
    if (app) {
      app.destroy(false, {
        children: true,
        texture: false,
        textureSource: false,
      });
      app = null;
    }
    fluidCanvas = null;
    composite = null;
  }
  const handle = renderVideoFromFrames({
    width,
    height,
    fps,
    codec: params.codec,
    durationSec: params.durationSec,
    drawFrame: (canvas, _i, tSec) => {
      if (!engine || !app || !composite) {
        throw new Error("导出会话未初始化或已释放");
      }
      drawExportFrame(
        engine,
        app,
        composite,
        fluidCanvas,
        fluidOnTop,
        width,
        height,
        fps,
        tSec,
        settings.background.solidColor,
      );
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("无法获取编码画布 2D 上下文");
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(composite as CanvasImageSource, 0, 0);
    },
  });
  return { handle, init, dispose };
}
