import { ref, type Ref } from "vue";
import { useFilePicker } from "@/composables/useFilePicker";
import {
  VIDEO_CODECS,
  isCodecSupported,
  isWebCodecsSupported,
  type VideoCodecValue,
} from "@/utils/video/videoExport";
import type { VideoExportHandle } from "@/utils/video/encodePipeline";
import {
  ExportSuspension,
  type ExportSuspender,
} from "@/utils/video/exportSuspension";
import type { WaterfallVideoExportSession } from "../videoExport/waterfallVideoRenderer";
import type { ScheduledNote, WaterfallPianoSettings } from "../types";
const isExporting = ref(false);
const progress = ref(0);
const error = ref<string | null>(null);
const done = ref(false);
const codec = ref<VideoCodecValue>("avc");
const shortSide = ref<number>(1080);
const fps = ref<number>(30);
const codecSupport = ref<Partial<Record<VideoCodecValue, boolean>>>({});
const codecProbeDone = ref(false);
const encodingMode = ref<"gpu" | "cpu" | null>(null);
const realtimeFactor = ref<number | null>(null);
const webCodecsSupported = isWebCodecsSupported();
const hasContent = ref(false);
let handle: VideoExportHandle | null = null;
const suspension = new ExportSuspension();
let exportSourceProvider: (() => WaterfallExportSource | null) | null = null;
export interface WaterfallExportSource {
  notes: ScheduledNote[];
  durationSec: number;
  fileName: string;
  settings: WaterfallPianoSettings;
  aspectRatio: number;
}
function timestampName(): string {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}
function isCancelled(e: unknown): boolean {
  return e instanceof Error && e.message.includes("已取消");
}
export function useWaterfallVideoExport() {
  function bindExportSource(
    provider: () => WaterfallExportSource | null,
  ): void {
    exportSourceProvider = provider;
  }
  function unbindExportSource(): void {
    exportSourceProvider = null;
  }
  function bindExportSuspender(suspender: ExportSuspender | null): void {
    suspension.bind(suspender);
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
  async function startExport(): Promise<void> {
    const source = exportSourceProvider?.();
    if (isExporting.value || !webCodecsSupported || !source) return;
    if (source.notes.length === 0 || source.durationSec <= 0) return;
    isExporting.value = true;
    progress.value = 0;
    error.value = null;
    done.value = false;
    encodingMode.value = null;
    realtimeFactor.value = null;
    const startedAt = performance.now();
    suspension.suspend();
    let session: WaterfallVideoExportSession | null = null;
    try {
      const { createWaterfallVideoSession } =
        await import("../videoExport/waterfallVideoRenderer");
      session = createWaterfallVideoSession({
        settings: source.settings,
        notes: source.notes,
        durationSec: source.durationSec,
        aspectRatio: source.aspectRatio,
        codec: codec.value,
        shortSide: shortSide.value,
        fps: fps.value,
      });
      await session.init();
      handle = session.handle;
      handle.onHardware((hw) => {
        encodingMode.value = hw ? "gpu" : "cpu";
      });
      handle.onProgress((r) => {
        progress.value = r;
        const elapsedSec = (performance.now() - startedAt) / 1000;
        if (elapsedSec > 0.5) {
          realtimeFactor.value = (r * source.durationSec) / elapsedSec;
        }
      });
      const blob = await handle.start();
      const baseName = source.fileName.replace(/\.(midi?|MIDI?)$/, "");
      await useFilePicker().saveFile(
        `${baseName || "waterfall"}_${timestampName()}.mp4`,
        blob,
        "video/mp4",
      );
      done.value = true;
    } catch (e) {
      if (!isCancelled(e)) {
        error.value = e instanceof Error ? e.message : String(e);
      }
    } finally {
      handle = null;
      await session?.dispose().catch(() => {});
      session = null;
      suspension.resume();
      isExporting.value = false;
    }
  }
  return {
    isExporting: isExporting as Ref<boolean>,
    progress: progress as Ref<number>,
    error: error as Ref<string | null>,
    done: done as Ref<boolean>,
    codec: codec as Ref<VideoCodecValue>,
    shortSide: shortSide as Ref<number>,
    fps: fps as Ref<number>,
    codecSupport,
    codecProbeDone,
    encodingMode: encodingMode as Ref<"gpu" | "cpu" | null>,
    realtimeFactor: realtimeFactor as Ref<number | null>,
    webCodecsSupported,
    hasContent,
    hasExportSource: (): boolean => exportSourceProvider?.() !== null,
    bindExportSource,
    unbindExportSource,
    bindExportSuspender,
    setContentAvailable,
    probeCodecs,
    startExport,
    cancel,
  };
}
