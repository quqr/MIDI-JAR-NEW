import i18n from "@/locales/i18n";
import { showToast } from "@/composables/useToast";
import { VIDEO_CODEC_LABELS } from "./videoExport";
import type { VideoExportPrecheckError } from "./exportPrecheck";

function tr(key: string, named?: Record<string, unknown>): string {
  return named ? i18n.global.t(key, named) : i18n.global.t(key);
}

/** 把预检查阻断原因转成用户可见文案（含可选编码）。 */
export function videoExportBlockMessage(
  error: VideoExportPrecheckError,
): string {
  switch (error.code) {
    case "already-exporting":
      return tr("videoExport.exportingBlocked");
    case "empty-content":
      return tr("videoExport.noContent");
    case "zero-duration":
      return tr("videoExport.zeroDuration");
    case "webcodecs-unsupported":
      return tr("videoExport.unsupported");
    case "camera-invalid":
      return tr("videoExport.cameraInvalid");
    case "codec-unsupported": {
      const supported = error.supportedCodecs ?? [];
      if (supported.length === 0) return tr("videoExport.noCodec");
      const options = supported
        .map((codec) => VIDEO_CODEC_LABELS[codec])
        .join(" / ");
      const current = error.codec ? VIDEO_CODEC_LABELS[error.codec] : "unknown";
      return tr("videoExport.codecUnsupported", {
        codec: current,
        options,
      });
    }
  }
}

export function notifyExportBlocked(error: VideoExportPrecheckError): string {
  const message = videoExportBlockMessage(error);
  showToast(message, { type: "error" });
  return message;
}

export function notifyExportCanceled(): void {
  showToast(tr("videoExport.canceled"), { type: "info" });
}

export function notifyExportSucceeded(file: string): void {
  showToast(tr("videoExport.doneWithFile", { file }), { type: "success" });
}

export function notifyExportFailed(reason: string): void {
  showToast(tr("videoExport.failedWithReason", { reason }), {
    type: "error",
  });
}
