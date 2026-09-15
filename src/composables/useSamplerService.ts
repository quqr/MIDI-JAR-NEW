import type { NoteEvent, StopFn } from "smplr";
import { watch } from "vue";
import { useSamplerStore, instrumentEvents } from "@/stores/sampler";
import { useVstStore } from "@/stores/vst";
import { createLogger } from "@/utils/logger";
import {
  initializeAudioContext,
  getAudioContext,
  getLoader,
  getScheduler,
  resetLoader,
  disposeAudioContext,
  audioContextInitialized,
} from "@/services/sampler/AudioContextService";
import { createInstrument } from "@/services/sampler/InstrumentFactory";
import { InstrumentCacheManager } from "@/services/sampler/InstrumentCacheManager";
import { runWithConcurrency } from "@/utils/concurrency";
import type { BatchDownloadResult } from "@/services/sampler/types";
import type { ToneSource } from "@/types/vst";
export type { BatchDownloadResult } from "@/services/sampler/types";
const logger = createLogger("SamplerService");
function currentToneSource(): ToneSource {
  return useSamplerStore().toneSource;
}
function isSilent(): boolean {
  return currentToneSource() === "none";
}
function vstCanSound(): boolean {
  const vst = useVstStore();
  return (
    useSamplerStore().soundEnabled === true && vst.status.state === "running"
  );
}
function toMidiNumber(note: number | string): number | null {
  if (typeof note === "number") {
    return Number.isFinite(note)
      ? Math.max(0, Math.min(127, Math.round(note)))
      : null;
  }
  const match = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(note.trim());
  if (!match) return null;
  const [, letter, accidental, octaveText] = match;
  const semitones: Record<string, number> = {
    C: 0,
    D: 2,
    E: 4,
    F: 5,
    G: 7,
    A: 9,
    B: 11,
  };
  const base = semitones[letter.toUpperCase()];
  if (base == null) return null;
  const shift = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  const midi = (Number(octaveText) + 1) * 12 + base + shift;
  if (!Number.isFinite(midi)) return null;
  return Math.max(0, Math.min(127, Math.round(midi)));
}
function toMidiVelocity(velocity: number): number {
  if (!Number.isFinite(velocity)) return 100;
  return Math.max(0, Math.min(127, Math.round(velocity)));
}
const MIDI_CHANNEL_0 = 0;
const STATUS_NOTE_ON = 0x90 | MIDI_CHANNEL_0;
const STATUS_CC = 0xb0 | MIDI_CHANNEL_0;
const CC_ALL_NOTES_OFF = 123;
function splitNoteEvent(event: NoteEvent): {
  note: number | string;
  velocity: number;
} {
  if (typeof event === "string" || typeof event === "number") {
    return { note: event, velocity: 100 };
  }
  return { note: event.note, velocity: event.velocity ?? 100 };
}
const cacheManager = new InstrumentCacheManager({
  createContext: () => ensureReady(),
  createInstrument: (info) => {
    const ctx = getAudioContext();
    return createInstrument(ctx, getLoader(ctx), getScheduler(ctx), info);
  },
});
async function ensureReady(): Promise<BaseAudioContext> {
  const ctx = await initializeAudioContext();
  const store = useSamplerStore();
  store.subscribeToEvents(); // 幂等，Store 内部有 eventsSubscribed 守卫
  return ctx;
}
async function loadInstrument(instrumentId: string): Promise<void> {
  const store = useSamplerStore();
  const info = store.gmInstrumentCatalogMap.get(instrumentId);
  if (!info) {
    const error = new Error(`Unknown instrument: ${instrumentId}`);
    instrumentEvents.onLoadError.internalInvoke({ instrumentId, error });
    throw error;
  }
  if (cacheManager.isReady(instrumentId)) {
    await cacheManager.load(instrumentId, info);
    instrumentEvents.onCacheSwitch.internalInvoke({ instrumentId });
    return;
  }
  const inflight = cacheManager.getLoadingPromise(instrumentId);
  if (inflight) {
    await inflight;
    return;
  }
  instrumentEvents.onLoadStart.internalInvoke({
    instrumentId,
    instrument: info,
  });
  try {
    const result = await cacheManager.load(instrumentId, info, {
      onProgress: (pct) =>
        instrumentEvents.onLoadProgress.internalInvoke({
          instrumentId,
          progress: pct,
        }),
    });
    if (result.fromCache) {
      instrumentEvents.onCacheSwitch.internalInvoke({ instrumentId });
    } else {
      instrumentEvents.onLoadSuccess.internalInvoke({
        instrumentId,
        instrument: info,
        fromCache: result.fromCache,
      });
    }
  } catch (err) {
    const error = err instanceof Error ? err : new Error(String(err));
    const lastId = cacheManager.getLastSuccessfulId();
    if (lastId) {
      instrumentEvents.onCacheSwitch.internalInvoke({ instrumentId: lastId });
    }
    instrumentEvents.onLoadError.internalInvoke({ instrumentId, error });
    throw err;
  }
}
function noteOn(note: number | string, velocity = 100): StopFn | null {
  if (isSilent()) return null;
  if (currentToneSource() === "vst") {
    if (vstCanSound()) {
      const midi = toMidiNumber(note);
      if (midi != null) {
        void useVstStore().sendMidi([
          STATUS_NOTE_ON,
          midi,
          toMidiVelocity(velocity),
        ]);
      }
    }
    return null;
  }
  const inst = cacheManager.getActive();
  if (!inst) return null;
  try {
    const event: NoteEvent = { note, velocity, stopId: note };
    return inst.start(event);
  } catch (err) {
    logger.error("[SamplerService] noteOn error: %s", err);
    return null;
  }
}
function noteOff(note: number | string): void {
  if (isSilent()) return;
  if (currentToneSource() === "vst") {
    if (vstCanSound()) {
      const midi = toMidiNumber(note);
      if (midi != null) {
        void useVstStore().sendMidi([STATUS_NOTE_ON, midi, 0]);
      }
    }
    return;
  }
  const inst = cacheManager.getActive();
  if (!inst) return;
  try {
    inst.stop({ stopId: note });
  } catch (err) {
    logger.error("[SamplerService] noteOff error: %s", err);
  }
}
function getAudioNow(): number | null {
  const inst = cacheManager.getActive();
  return inst ? inst.context.currentTime : null;
}
function scheduleNoteEvent(event: NoteEvent): StopFn | null {
  if (isSilent()) return null;
  if (currentToneSource() === "vst") {
    if (vstCanSound()) {
      const { note, velocity } = splitNoteEvent(event);
      const midi = toMidiNumber(note);
      if (midi != null) {
        void useVstStore().sendMidi([
          STATUS_NOTE_ON,
          midi,
          toMidiVelocity(velocity),
        ]);
      }
    }
    return null;
  }
  const inst = cacheManager.getActive();
  if (!inst) return null;
  try {
    return inst.start(event);
  } catch (err) {
    logger.error("[SamplerService] scheduleNoteEvent error: %s", err);
    return null;
  }
}
function stopByStopId(stopId: string | number, time?: number): void {
  if (isSilent()) return;
  if (currentToneSource() === "vst") {
    if (vstCanSound()) {
      const midi = toMidiNumber(stopId);
      if (midi != null) {
        void useVstStore().sendMidi([STATUS_NOTE_ON, midi, 0]);
      }
    }
    return;
  }
  const inst = cacheManager.getActive();
  if (!inst) return;
  try {
    inst.stop({ stopId, ...(time != null ? { time } : {}) });
  } catch (err) {
    logger.error("[SamplerService] stopByStopId error: %s", err);
  }
}
const vstNoteOffTimers = new Map<number, ReturnType<typeof setTimeout>>();
function scheduleVstNoteOff(midi: number, delayMs: number) {
  const previous = vstNoteOffTimers.get(midi);
  if (previous != null) clearTimeout(previous);
  const timer = setTimeout(() => {
    vstNoteOffTimers.delete(midi);
    void useVstStore().sendMidi([STATUS_NOTE_ON, midi, 0]);
  }, delayMs);
  vstNoteOffTimers.set(midi, timer);
}
function clearVstNoteOffTimers() {
  for (const timer of vstNoteOffTimers.values()) clearTimeout(timer);
  vstNoteOffTimers.clear();
}
function playNote(
  note: number | string,
  velocity = 100,
  duration?: number,
): StopFn | null {
  if (isSilent()) return null;
  if (currentToneSource() === "vst") {
    if (vstCanSound()) {
      const midi = toMidiNumber(note);
      if (midi != null) {
        const vel = toMidiVelocity(velocity);
        void useVstStore().sendMidi([STATUS_NOTE_ON, midi, vel]);
        if (duration != null && duration > 0) {
          scheduleVstNoteOff(midi, duration * 1000);
        }
      }
    }
    return null;
  }
  const inst = cacheManager.getActive();
  if (!inst) return null;
  try {
    const event: NoteEvent = {
      note,
      velocity,
      ...(duration != null ? { duration } : {}),
    };
    return inst.start(event);
  } catch (err) {
    logger.error("[SamplerService] playNote error: %s", err);
    return null;
  }
}
function stopNote(note: number | string): void {
  if (isSilent()) return;
  noteOff(note);
}
function stopAllNotes(): void {
  if (isSilent()) return;
  if (currentToneSource() === "vst") {
    clearVstNoteOffTimers();
    if (useVstStore().status.state === "running") {
      void useVstStore().sendMidi([STATUS_CC, CC_ALL_NOTES_OFF, 0]);
    }
    return;
  }
  const inst = cacheManager.getActive();
  if (!inst) return;
  try {
    inst.stop();
  } catch (err) {
    logger.error("[SamplerService] stopAllNotes error: %s", err);
  }
}
const VST_UNLOAD_DELAY_MS = 30_000;
let vstUnloadTimer: ReturnType<typeof setTimeout> | null = null;
function cancelVstUnload() {
  if (vstUnloadTimer != null) {
    clearTimeout(vstUnloadTimer);
    vstUnloadTimer = null;
  }
}
function scheduleVstUnload() {
  cancelVstUnload();
  vstUnloadTimer = setTimeout(() => {
    vstUnloadTimer = null;
    void useVstStore().unload();
  }, VST_UNLOAD_DELAY_MS);
}
let toneSourceWatcherInstalled = false;
function installToneSourceWatcher() {
  if (toneSourceWatcherInstalled) return;
  toneSourceWatcherInstalled = true;
  const samplerStore = useSamplerStore();
  watch(
    () => samplerStore.toneSource,
    (next) => {
      if (next === "vst") {
        cancelVstUnload();
      } else {
        clearVstNoteOffTimers();
        void useVstStore().sendMidi([STATUS_CC, CC_ALL_NOTES_OFF, 0]);
        scheduleVstUnload();
      }
    },
  );
}
async function getCacheSize(): Promise<number> {
  try {
    const cacheNames = await caches.keys();
    let totalSize = 0;
    for (const name of cacheNames) {
      if (name.includes("midi-jar-sampler")) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        for (const req of requests) {
          const response = await cache.match(req);
          if (response) {
            const blob = await response.blob();
            totalSize += blob.size;
          }
        }
      }
    }
    return totalSize;
  } catch (err) {
    logger.warn("[SamplerService] getCacheSize error: %s", err);
    return 0;
  }
}
async function clearCache(): Promise<string | null> {
  const currentId = cacheManager.getLastSuccessfulId();
  const active = cacheManager.getActive();
  if (active) {
    try {
      active.dispose();
    } catch (err) {
      logger.warn("[SamplerService] dispose during clearCache error: %s", err);
    }
  }
  try {
    const cacheNames = await caches.keys();
    for (const name of cacheNames) {
      if (name.includes("midi-jar-sampler")) {
        await caches.delete(name);
      }
    }
  } catch (err) {
    logger.error("[SamplerService] clearCache error: %s", err);
  }
  resetLoader();
  cacheManager.resetLastSuccessful();
  logger.info("[SamplerService] Cache cleared");
  return currentId;
}
function unloadInstrument(instrumentId: string): boolean {
  return cacheManager.unload(instrumentId);
}
export async function batchDownloadInstruments(
  instrumentIds: string[],
  concurrency = 16,
): Promise<BatchDownloadResult> {
  const store = useSamplerStore();
  const result: BatchDownloadResult = { succeeded: [], failed: [] };
  logger.info(
    "[SamplerService] Starting batch download for %d instruments (concurrency: %d)",
    instrumentIds.length,
    concurrency,
  );
  instrumentEvents.onBatchStart.internalInvoke({
    total: instrumentIds.length,
  });
  const activeDownloads = new Set<string>();
  const tasks = instrumentIds.map((id) => async () => {
    activeDownloads.add(id);
    try {
      const info = store.gmInstrumentCatalogMap.get(id);
      if (!info) throw new Error(`Unknown instrument: ${id}`);
      if (store.instruments[id]?.loaded) {
        result.succeeded.push(id);
        return;
      }
      instrumentEvents.onLoadStart.internalInvoke({
        instrumentId: id,
        instrument: info,
      });
      await cacheManager.downloadToCache(id, info, (pct) =>
        instrumentEvents.onLoadProgress.internalInvoke({
          instrumentId: id,
          progress: pct,
        }),
      );
      instrumentEvents.onLoadSuccess.internalInvoke({
        instrumentId: id,
        instrument: info,
        fromCache: false,
      });
      result.succeeded.push(id);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const error = err instanceof Error ? err : new Error(msg);
      instrumentEvents.onLoadError.internalInvoke({
        instrumentId: id,
        error,
      });
      result.failed.push({ id, error: msg });
    } finally {
      activeDownloads.delete(id);
      const completed = result.succeeded.length + result.failed.length;
      const progress = Math.round((completed / instrumentIds.length) * 100);
      instrumentEvents.onBatchProgress.internalInvoke({
        completed,
        total: instrumentIds.length,
        progress,
        activeDownloads: Array.from(activeDownloads),
      });
    }
  });
  await runWithConcurrency(tasks, concurrency);
  instrumentEvents.onBatchComplete.internalInvoke({
    succeeded: result.succeeded,
    failed: result.failed,
  });
  logger.info(
    "[SamplerService] Batch download complete: %d succeeded, %d failed",
    result.succeeded.length,
    result.failed.length,
  );
  return result;
}
function dispose(): void {
  cancelVstUnload();
  clearVstNoteOffTimers();
  cacheManager.disposeAll();
  disposeAudioContext();
  logger.info("[SamplerService] Disposed");
}
export function useSamplerService() {
  return {
    isInitialized: audioContextInitialized,
    cachePool: cacheManager.getPool(),
    events: instrumentEvents,
    loadInstrument,
    unloadInstrument,
    playNote,
    noteOn,
    noteOff,
    getAudioNow,
    scheduleNoteEvent,
    stopByStopId,
    stopNote,
    stopAllNotes,
    getCacheSize,
    clearCache,
    dispose,
    batchDownloadInstruments,
    installToneSourceWatcher,
    cancelVstUnload,
  };
}
