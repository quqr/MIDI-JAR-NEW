import { watch } from "vue";
import { useVstStore } from "@/stores/vst";
import { createLogger } from "@/utils/logger";
import {
  disposePianoSampler,
  pianoAllNotesOff,
  pianoNoteOff,
  pianoNoteOn,
  pianoScheduleNote,
  pianoStopScheduled,
  preloadPianoSampler,
} from "@/services/piano/pianoSampler";
const logger = createLogger("VstAudio");

/**
 * Tone 只用于读取音频时钟（getAudioNow），却因静态 import 被拖进首屏：
 * App.vue 与十余个页面都引本模块。改为首次取时钟时异步加载，首屏因此少约 220KB。
 *
 * 降级是安全的：所有调用方都按「AudioContext 未启动返回 null」处理
 * （`?? 0` / `?? when` / 关闭 lookahead）。而任何自 Tone 派生的时间戳，
 * 必然意味着 Tone 已加载，不会出现两套时钟混用。
 */
type ToneModule = typeof import("tone");
let toneModule: ToneModule | null = null;
let toneLoading = false;

function loadTone(): void {
  if (toneModule || toneLoading) return;
  toneLoading = true;
  void import("tone")
    .then((mod) => {
      toneModule = mod;
    })
    .catch((e: unknown) => {
      logger.warn(`Tone 加载失败: ${String(e)}`);
    })
    .finally(() => {
      toneLoading = false;
    });
}

const MIDI_CHANNEL_0 = 0;
const STATUS_NOTE_ON = 0x90 | MIDI_CHANNEL_0;
const STATUS_CC = 0xb0 | MIDI_CHANNEL_0;
const CC_ALL_NOTES_OFF = 123;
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
function canSound(): boolean {
  const vst = useVstStore();
  return vst.soundEnabled && vst.canSound;
}
function sendNoteOn(midi: number, velocity: number): void {
  const vst = useVstStore();
  const midiVelocity = toMidiVelocity(velocity);
  if (vst.toneSource === "piano") {
    pianoNoteOn(midi, midiVelocity);
    return;
  }
  void vst.sendMidi([STATUS_NOTE_ON, midi, midiVelocity]);
}
function sendNoteOff(midi: number): void {
  const vst = useVstStore();
  if (vst.toneSource === "piano") {
    pianoNoteOff(midi);
    return;
  }
  void vst.sendMidi([STATUS_NOTE_ON, midi, 0]);
}
interface ScheduledStop {
  midi: number;
  noteOffTimer: ReturnType<typeof setTimeout> | null;
}
const scheduledByStopId = new Map<string | number, ScheduledStop>();
const pendingStarts = new Map<string | number, ReturnType<typeof setTimeout>>();
function clearScheduled(stopId: string | number): ScheduledStop | null {
  const entry = scheduledByStopId.get(stopId);
  if (!entry) return null;
  if (entry.noteOffTimer != null) clearTimeout(entry.noteOffTimer);
  scheduledByStopId.delete(stopId);
  return entry;
}
function noteOn(note: number | string, velocity = 100): null {
  if (!canSound()) return null;
  const midi = toMidiNumber(note);
  if (midi != null) sendNoteOn(midi, velocity);
  return null;
}
function noteOff(note: number | string): void {
  if (!canSound()) return;
  const midi = toMidiNumber(note);
  if (midi != null) sendNoteOff(midi);
}
function playNote(
  note: number | string,
  velocity = 100,
  duration?: number,
): null {
  if (!canSound()) return null;
  const midi = toMidiNumber(note);
  if (midi == null) return null;
  sendNoteOn(midi, velocity);
  if (duration != null && duration > 0) {
    setTimeout(() => sendNoteOff(midi), duration * 1000);
  }
  return null;
}
function stopNote(note: number | string): void {
  noteOff(note);
}
function clearFacadeTimers(): void {
  for (const entry of scheduledByStopId.values()) {
    if (entry.noteOffTimer != null) clearTimeout(entry.noteOffTimer);
  }
  scheduledByStopId.clear();
  for (const timer of pendingStarts.values()) clearTimeout(timer);
  pendingStarts.clear();
}
function stopAllNotes(): void {
  const vst = useVstStore();
  if (vst.toneSource === "piano") {
    clearFacadeTimers();
    pianoAllNotesOff();
    return;
  }
  if (!canSound()) return;
  clearFacadeTimers();
  void vst.sendMidi([STATUS_CC, CC_ALL_NOTES_OFF, 0]);
}
interface ScheduleNoteEvent {
  note: number | string;
  velocity?: number;
  time?: number;
  duration?: number;
  stopId?: string | number;
}
function scheduleNoteEvent(event: ScheduleNoteEvent): null {
  if (!canSound()) return null;
  const midi = toMidiNumber(event.note);
  if (midi == null) return null;
  const vst = useVstStore();
  if (vst.toneSource === "piano") {
    const targetTime = event.time ?? getAudioNow() ?? 0;
    pianoScheduleNote(
      midi,
      toMidiVelocity(event.velocity ?? 100),
      targetTime,
      event.duration ?? 0,
      event.stopId,
    );
    return null;
  }
  const now = getAudioNow() ?? 0;
  const delayMs =
    event.time != null ? Math.max(0, (event.time - now) * 1000) : 0;
  const velocity = event.velocity ?? 100;
  const duration = event.duration;
  const stopId = event.stopId;
  // 覆盖同 stopId 的旧调度：取消未开始的 noteOn 并停掉旧音
  if (stopId !== undefined) {
    const prevStart = pendingStarts.get(stopId);
    if (prevStart != null) clearTimeout(prevStart);
    pendingStarts.delete(stopId);
    const prev = clearScheduled(stopId);
    if (prev) sendNoteOff(prev.midi);
  }
  const startTimer = setTimeout(() => {
    if (stopId !== undefined) pendingStarts.delete(stopId);
    sendNoteOn(midi, velocity);
    if (duration != null && duration > 0) {
      const noteOffTimer = setTimeout(() => {
        if (stopId !== undefined) scheduledByStopId.delete(stopId);
        sendNoteOff(midi);
      }, duration * 1000);
      if (stopId !== undefined) {
        scheduledByStopId.set(stopId, { midi, noteOffTimer });
      }
    }
  }, delayMs);
  if (stopId !== undefined) {
    pendingStarts.set(stopId, startTimer);
  }
  return null;
}
function stopByStopId(stopId: string | number, _time?: number): void {
  void _time;
  if (useVstStore().toneSource === "piano") {
    pianoStopScheduled(stopId);
    return;
  }
  const startTimer = pendingStarts.get(stopId);
  if (startTimer != null) {
    clearTimeout(startTimer);
    pendingStarts.delete(stopId);
  }
  const entry = clearScheduled(stopId);
  if (entry) sendNoteOff(entry.midi);
}
function getAudioNow(): number | null {
  if (!toneModule) {
    loadTone();
    return null;
  }
  try {
    return toneModule.getContext().rawContext.currentTime;
  } catch {
    return null;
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
function scheduleIdlePianoPreload() {
  if (useVstStore().toneSource !== "piano") return;
  const run = () => {
    if (useVstStore().toneSource === "piano") void preloadPianoSampler();
  };
  const idle = (
    globalThis as {
      requestIdleCallback?: (
        callback: () => void,
        options?: { timeout: number },
      ) => number;
    }
  ).requestIdleCallback;
  if (typeof idle === "function") {
    idle(run, { timeout: 2000 });
  } else {
    setTimeout(run, 0);
  }
}
function installToneSourceWatcher() {
  if (toneSourceWatcherInstalled) return;
  toneSourceWatcherInstalled = true;
  const vstStore = useVstStore();
  watch(
    () => vstStore.toneSource,
    (next, prev) => {
      if (prev === "piano" && next !== "piano") {
        pianoAllNotesOff();
        disposePianoSampler();
      }
      if (prev === "vst" && next !== "vst") {
        clearFacadeTimers();
        void vstStore.sendMidi([STATUS_CC, CC_ALL_NOTES_OFF, 0]);
        scheduleVstUnload();
      }
      if (next === "vst") {
        cancelVstUnload();
      }
      if (next === "piano") {
        void preloadPianoSampler();
      }
    },
  );
  scheduleIdlePianoPreload();
}
function dispose(): void {
  cancelVstUnload();
  clearFacadeTimers();
  disposePianoSampler();
  logger.info("[VstAudio] Disposed");
}
export function useVstAudio() {
  return {
    noteOn,
    noteOff,
    playNote,
    stopNote,
    stopAllNotes,
    scheduleNoteEvent,
    stopByStopId,
    getAudioNow,
    installToneSourceWatcher,
    cancelVstUnload,
    dispose,
  };
}
