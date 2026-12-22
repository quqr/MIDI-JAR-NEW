import { VIDEO_CODECS, type VideoCodecValue } from "./videoExport";

export type VideoExportBlockCode =
  | "already-exporting"
  | "empty-content"
  | "zero-duration"
  | "webcodecs-unsupported"
  | "codec-unsupported"
  | "camera-invalid";

export interface VideoExportPrecheckError {
  code: VideoExportBlockCode;
  /** codec-unsupported 时被拒绝的当前编码 */
  codec?: VideoCodecValue;
  /** codec-unsupported 时可选的其他编码（按 VIDEO_CODECS 顺序） */
  supportedCodecs?: VideoCodecValue[];
}

export interface VideoExportCameraInput {
  width: number;
  height: number;
  contentHeightPx?: number;
  centerYPct?: number;
}

export interface VideoExportPrecheckInput {
  isExporting: boolean;
  hasContent: boolean;
  durationSec: number;
  webCodecsSupported: boolean;
  codec: VideoCodecValue;
  codecSupport: Partial<Record<VideoCodecValue, boolean>>;
  camera?: VideoExportCameraInput | null;
}

export type VideoExportPrecheckResult =
  | { ok: true }
  | { ok: false; error: VideoExportPrecheckError };

function isPositiveFinite(value: number | undefined): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

export function isCameraInputValid(camera: VideoExportCameraInput): boolean {
  if (!isPositiveFinite(camera.width) || !isPositiveFinite(camera.height)) {
    return false;
  }
  if (
    camera.contentHeightPx !== undefined &&
    !isPositiveFinite(camera.contentHeightPx)
  ) {
    return false;
  }
  if (
    camera.centerYPct !== undefined &&
    (typeof camera.centerYPct !== "number" ||
      !Number.isFinite(camera.centerYPct))
  ) {
    return false;
  }
  return true;
}

/**
 * 导出前统一预检查：按“进行中 → 环境 → 内容 → 相机 → 编码”顺序返回第一个阻断原因。
 */
export function precheckVideoExport(
  input: VideoExportPrecheckInput,
): VideoExportPrecheckResult {
  if (input.isExporting) {
    return { ok: false, error: { code: "already-exporting" } };
  }
  if (!input.webCodecsSupported) {
    return { ok: false, error: { code: "webcodecs-unsupported" } };
  }
  if (!input.hasContent) {
    return { ok: false, error: { code: "empty-content" } };
  }
  if (!isPositiveFinite(input.durationSec)) {
    return { ok: false, error: { code: "zero-duration" } };
  }
  if (input.camera && !isCameraInputValid(input.camera)) {
    return { ok: false, error: { code: "camera-invalid" } };
  }
  if (input.codecSupport[input.codec] !== true) {
    const supportedCodecs = VIDEO_CODECS.filter(
      (candidate) => input.codecSupport[candidate.value] === true,
    ).map((candidate) => candidate.value);
    return {
      ok: false,
      error: {
        code: "codec-unsupported",
        codec: input.codec,
        supportedCodecs,
      },
    };
  }
  return { ok: true };
}
