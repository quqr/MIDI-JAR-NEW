import { ref } from "vue";
import { useFilePicker } from "@/composables/useFilePicker";
import {
  VIDEO_CODECS,
  isCodecSupported,
  isWebCodecsSupported,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
import { cameraDefaultRect } from "../utils/scoreFrameBuilder";
import {
  ExportSuspension,
  type ExportSuspender,
} from "@/utils/video/exportSuspension";
import { precheckVideoExport } from "@/utils/video/exportPrecheck";
import type { VideoExportPrecheckError } from "@/utils/video/exportPrecheck";
import {
  notifyExportBlocked,
  notifyExportCanceled,
  notifyExportFailed,
  notifyExportSucceeded,
} from "@/utils/video/exportFeedback";
import type {
  VideoExportHandle,
  VideoExportParams,
} from "../utils/videoEncoder";
const isExporting = ref(false);
const progress = ref(0);
const error = ref<string | null>(null);
const done = ref(false);
const savedFile = ref<string | null>(null);
const lastBlock = ref<VideoExportPrecheckError | null>(null);
const hasContent = ref(false);
const codec = ref<VideoCodecValue>("avc");
const shortSide = ref<number>(1080);
const fps = ref<number>(30);
const cameraWidth = ref(0);
const cameraHeight = ref(0);
const cameraCenterY = ref(50);
const cameraPreview = ref(true);
const codecSupport = ref<Partial<Record<VideoCodecValue, boolean>>>({});
const codecProbeDone = ref(false);
const encodingMode = ref<"gpu" | "cpu" | null>(null);
const realtimeFactor = ref<number | null>(null);
const webCodecsSupported = isWebCodecsSupported();
let handle: VideoExportHandle | null = null;
const suspension = new ExportSuspension();
function timestampName(): string {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
function isCancelled(e: unknown): boolean {
  return e instanceof Error && e.message.includes("已取消");
}
export function useVideoExport() {
  function bindExportSuspender(suspender: ExportSuspender | null): void {
    suspension.bind(suspender);
  }
  function initCamera(contentHeightPx: number): void {
    if (contentHeightPx <= 0) return;
    const rect = cameraDefaultRect(contentHeightPx);
    cameraWidth.value = rect.width;
    cameraHeight.value = rect.height;
    cameraCenterY.value = 50;
  }
  function setContentAvailable(available: boolean): void {
    hasContent.value = available;
  }
  async function probeCodecs(): Promise<void> {
    if (codecProbeDone.value) return;
    codecProbeDone.value = true;
    const results = await Promise.all(
      VIDEO_CODECS.map(
        async (c) => [c.value, await isCodecSupported(c.value)] as const,
      ),
    );
    codecSupport.value = Object.fromEntries(results);
    if (!codecSupport.value[codec.value]) {
      const fallback = VIDEO_CODECS.find((c) => codecSupport.value[c.value]);
      if (fallback) codec.value = fallback.value;
    }
  }
  function cancel(): void {
    handle?.cancel();
  }
  async function run(
    base: Omit<VideoExportParams, "codec" | "shortSide" | "fps" | "camera">,
  ): Promise<void> {
    const precheck = precheckVideoExport({
      isExporting: isExporting.value,
      hasContent: hasContent.value && base.primitives.items.length > 0,
      durationSec: base.durationSec,
      webCodecsSupported,
      codec: codec.value,
      codecSupport: codecSupport.value,
      camera: {
        width: cameraWidth.value,
        height: cameraHeight.value,
        contentHeightPx: base.contentHeightPx,
        centerYPct: cameraCenterY.value,
      },
    });
    if (!precheck.ok) {
      lastBlock.value = precheck.error;
      const message = notifyExportBlocked(precheck.error);
      if (precheck.error.code !== "already-exporting") error.value = message;
      return;
    }
    lastBlock.value = null;
    isExporting.value = true;
    progress.value = 0;
    error.value = null;
    done.value = false;
    savedFile.value = null;
    encodingMode.value = null;
    realtimeFactor.value = null;
    const startedAt = performance.now();
    suspension.suspend();
    try {
      const { renderScoreVideo } = await import("../utils/videoEncoder");
      handle = renderScoreVideo({
        ...base,
        codec: codec.value,
        shortSide: shortSide.value,
        fps: fps.value,
        camera: {
          width: cameraWidth.value,
          height: cameraHeight.value,
          centerYPct: cameraCenterY.value,
        },
      });
      handle.onHardware((hw) => {
        encodingMode.value = hw ? "gpu" : "cpu";
      });
      handle.onProgress((r) => {
        progress.value = r;
        const elapsedSec = (performance.now() - startedAt) / 1000;
        if (elapsedSec > 0.5) {
          realtimeFactor.value = (r * base.durationSec) / elapsedSec;
        }
      });
      const blob = await handle.start();
      const fileName = `score_${timestampName()}.mp4`;
      const savedPath = await useFilePicker().saveFile(
        fileName,
        blob,
        "video/mp4",
      );
      if (!savedPath) {
        progress.value = 0;
        realtimeFactor.value = null;
        notifyExportCanceled();
        return;
      }
      savedFile.value = savedPath;
      done.value = true;
      notifyExportSucceeded(savedPath);
    } catch (e) {
      if (isCancelled(e)) {
        progress.value = 0;
        realtimeFactor.value = null;
        notifyExportCanceled();
      } else {
        const message = e instanceof Error ? e.message : String(e);
        error.value = message;
        notifyExportFailed(message);
      }
    } finally {
      handle = null;
      suspension.resume();
      isExporting.value = false;
    }
  }
  return {
    isExporting,
    progress,
    error,
    done,
    savedFile,
    lastBlock,
    hasContent,
    codec,
    shortSide,
    fps,
    cameraWidth,
    cameraHeight,
    cameraCenterY,
    cameraPreview,
    codecSupport,
    codecProbeDone,
    encodingMode,
    realtimeFactor,
    webCodecsSupported,
    initCamera,
    setContentAvailable,
    probeCodecs,
    bindExportSuspender,
    run,
    cancel,
  };
}
