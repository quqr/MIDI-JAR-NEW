import type { PrimitiveIndex } from "./primitives";
import { drawScoreFrame, type ScoreContext2D } from "./scoreCanvasRenderer";
import {
  buildFrameOptions,
  clampCameraRect,
  deriveViewAtTime,
  type ScoreFrameInputs,
} from "./scoreFrameBuilder";
import {
  videoCanvasSizeForRatio,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
import {
  renderVideoFromFrames,
  type VideoExportHandle,
} from "@/utils/video/encodePipeline";
import type { BeatXPoint, TempoSegment } from "./beatMap";
export type { VideoExportHandle } from "@/utils/video/encodePipeline";
export interface CameraRectSettings {
  width: number;
  height: number;
  centerYPct: number;
}
export interface VideoExportParams {
  primitives: PrimitiveIndex;
  beatXMap: BeatXPoint[];
  tempoMap: TempoSegment[];
  contentHeightPx: number;
  durationSec: number;
  frameInputs: ScoreFrameInputs;
  codec: VideoCodecValue;
  camera: CameraRectSettings;
  shortSide: number;
  fps: number;
}
export function renderScoreVideo(params: VideoExportParams): VideoExportHandle {
  const rect = clampCameraRect(
    params.camera.width,
    params.camera.height,
    params.camera.centerYPct,
    params.contentHeightPx,
  );
  const { width, height } = videoCanvasSizeForRatio(
    rect.width / rect.height,
    params.shortSide,
  );
  return renderVideoFromFrames({
    width,
    height,
    fps: params.fps,
    codec: params.codec,
    durationSec: params.durationSec,
    drawFrame: (canvas, i, tSec) => {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("无法获取离屏画布 2D 上下文");
      const zoom = height / rect.height;
      const { view, playheadX } = deriveViewAtTime({
        timeSec: tSec,
        beatXMap: params.beatXMap,
        tempoMap: params.tempoMap,
        zoom,
        cssWidth: width,
        cssHeight: height,
        scanlinePosition: params.frameInputs.scanlinePosition,
        snapPosition: params.frameInputs.snapPosition,
        contentHeightPx: params.contentHeightPx,
        offsetYOverride: rect.top,
      });
      drawScoreFrame(
        ctx as unknown as ScoreContext2D,
        params.primitives,
        buildFrameOptions(
          params.frameInputs,
          view,
          width,
          height,
          1, // 离屏画布 dpr = 1（分辨率即画布像素）
          playheadX,
        ),
      );
      void i;
    },
  });
}
