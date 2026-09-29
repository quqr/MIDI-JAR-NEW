import {
  BufferTarget,
  EncodedPacket,
  EncodedVideoPacketSource,
  Mp4OutputFormat,
  Output,
} from "mediabunny";
import {
  selectEncoderSpecs,
  videoBitrate,
  type VideoCodecSpec,
  type VideoCodecValue,
} from "./videoExport";
export interface VideoExportHandle {
  start(): Promise<Blob>;
  cancel(): void;
  onProgress(cb: (ratio: number) => void): void;
  onHardware(cb: (hw: boolean) => void): void;
}
export interface VideoFramePipelineParams {
  width: number;
  height: number;
  fps: number;
  codec: VideoCodecValue;
  durationSec: number;
  drawFrame: (
    canvas: OffscreenCanvas | HTMLCanvasElement,
    i: number,
    tSec: number,
  ) => void;
}
const YIELD_BUDGET_MS = 8;
const KEYFRAME_INTERVAL_SEC = 2;
const MAX_ENCODE_QUEUE = 60;
let yieldChannel: MessageChannel | null = null;
function yieldToUi(): Promise<void> {
  yieldChannel ??= new MessageChannel();
  return new Promise((resolve) => {
    yieldChannel!.port1.onmessage = () => resolve();
    yieldChannel!.port2.postMessage(null);
  });
}
function createOffscreenCanvas(
  width: number,
  height: number,
): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== "undefined") {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
function createOutputFormat(): Mp4OutputFormat {
  return new Mp4OutputFormat({ fastStart: "in-memory" });
}
export function renderVideoFromFrames(
  params: VideoFramePipelineParams,
): VideoExportHandle {
  let cancelled = false;
  let progressCb: ((ratio: number) => void) | null = null;
  let hardwareCb: ((hw: boolean) => void) | null = null;
  async function encodeWithSpec(
    spec: VideoCodecSpec,
    total: number,
    bitrate: number,
    fps: number,
  ): Promise<Blob> {
    const { width, height } = params;
    const canvas = createOffscreenCanvas(width, height);
    const target = new BufferTarget();
    const output = new Output({
      format: createOutputFormat(),
      target,
    });
    const source = new EncodedVideoPacketSource(spec.packetCodec);
    output.addVideoTrack(source, { frameRate: fps });
    await output.start();
    let encoderError: Error | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => {
        void source
          .add(EncodedPacket.fromEncodedChunk(chunk), meta)
          .catch((e: unknown) => {
            encoderError = e instanceof Error ? e : new Error(String(e));
          });
      },
      error: (e: DOMException) => {
        encoderError = e;
      },
    });
    encoder.configure({
      codec: spec.encoderCodec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: "quality",
      ...(spec.hardwareAcceleration
        ? { hardwareAcceleration: spec.hardwareAcceleration }
        : {}),
    });
    const keyframeEvery = Math.max(
      1,
      Math.round(fps * KEYFRAME_INTERVAL_SEC),
    );
    const timestampUs = 1e6 / fps;
    let lastYieldAt = performance.now();
    try {
      for (let i = 0; i < total; i++) {
        if (cancelled) throw new Error("已取消导出");
        if (encoderError) throw encoderError;
        params.drawFrame(canvas, i, i / fps);
        const frame = new VideoFrame(canvas, {
          timestamp: Math.round(i * timestampUs),
          duration: Math.round(timestampUs),
        });
        encoder.encode(frame, { keyFrame: i % keyframeEvery === 0 });
        frame.close();
        if (encoder.encodeQueueSize > MAX_ENCODE_QUEUE) {
          await new Promise<void>((r) =>
            encoder.addEventListener("dequeue", () => r(), { once: true }),
          );
        }
        if (performance.now() - lastYieldAt >= YIELD_BUDGET_MS) {
          progressCb?.(i / total);
          await yieldToUi();
          lastYieldAt = performance.now();
        }
      }
      progressCb?.(1);
      await encoder.flush();
    } catch (e) {
      if (output.state === "started" || output.state === "pending") {
        await output.cancel().catch(() => {});
      }
      throw e;
    } finally {
      if (encoder.state !== "closed") encoder.close();
    }
    if (encoderError) throw encoderError;
    await output.finalize();
    if (!target.buffer) throw new Error("封装输出为空");
    return new Blob([target.buffer], { type: spec.mime });
  }
  return {
    onProgress(cb: (ratio: number) => void): void {
      progressCb = cb;
    },
    onHardware(cb: (hw: boolean) => void): void {
      hardwareCb = cb;
    },
    cancel(): void {
      cancelled = true;
    },
    async start(): Promise<Blob> {
      const { width, height, fps } = params;
      const total = Math.max(1, Math.ceil(params.durationSec * fps));
      const bitrate = videoBitrate(width, height, fps);
      // isConfigSupported 通过≠实际编码可用：按 GPU→默认→软件兜底顺序重试
      const specs = await selectEncoderSpecs(
        params.codec,
        width,
        height,
        bitrate,
        fps,
      );
      let lastError: Error = new Error("编码失败");
      for (const spec of specs) {
        if (cancelled) throw new Error("已取消导出");
        try {
          hardwareCb?.(spec.hardwareAcceleration === "prefer-hardware");
          return await encodeWithSpec(spec, total, bitrate, fps);
        } catch (e) {
          if (cancelled) {
            const err = e instanceof Error ? e : new Error(String(e));
            err.message = "已取消导出";
            throw err;
          }
          lastError = e instanceof Error ? e : new Error(String(e));
        }
      }
      throw lastError;
    },
  };
}
