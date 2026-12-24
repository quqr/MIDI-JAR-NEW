import { readonly, ref } from "vue";
import type { Sampler } from "tone";
import { createLogger } from "@/utils/logger";

const logger = createLogger("PianoSampler");

export type PianoSamplerStatus = "idle" | "loading" | "ready" | "error";

/** 采样器总增益（-6dB），避免和弦叠加时削波 */
export const PIANO_MASTER_VOLUME_DB = -6;
/** 松键后的自然衰减时间（秒） */
export const PIANO_RELEASE_SECONDS = 1;
/** 提前按 AudioContext 绝对时间排程的窗口（秒） */
export const PIANO_SCHEDULE_LEAD_SECONDS = 0.05;
/** 单层样本下的力度增益下限 */
export const PIANO_VELOCITY_FLOOR = 0.3;

/**
 * 26 个单力度层样本覆盖 A1–C8（每 3 个半音一个），
 * A0–G#1 由 Tone.Sampler 就近移调；样本来源与许可见 public/samples/piano/NOTICE.txt
 */
export const PIANO_SAMPLE_URLS: Readonly<Record<string, string>> = {
  A1: "A1.mp3",
  C2: "C2.mp3",
  "D#2": "Ds2.mp3",
  "F#2": "Fs2.mp3",
  A2: "A2.mp3",
  C3: "C3.mp3",
  "D#3": "Ds3.mp3",
  "F#3": "Fs3.mp3",
  A3: "A3.mp3",
  C4: "C4.mp3",
  "D#4": "Ds4.mp3",
  "F#4": "Fs4.mp3",
  A4: "A4.mp3",
  C5: "C5.mp3",
  "D#5": "Ds5.mp3",
  "F#5": "Fs5.mp3",
  A5: "A5.mp3",
  C6: "C6.mp3",
  "D#6": "Ds6.mp3",
  "F#6": "Fs6.mp3",
  A6: "A6.mp3",
  C7: "C7.mp3",
  "D#7": "Ds7.mp3",
  "F#7": "Fs7.mp3",
  A7: "A7.mp3",
  C8: "C8.mp3",
};

export function pianoSampleBaseUrl(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base}samples/piano/`;
}

const NOTE_NAMES = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
];

export function midiToNoteName(midi: number): string {
  const value = Math.max(0, Math.min(127, Math.round(midi)));
  return `${NOTE_NAMES[value % 12]}${Math.floor(value / 12) - 1}`;
}

/** 0–127 力度 → 增益：0.3 + 0.7 * (v/127)^1.5 */
export function velocityToGain(velocity: number): number {
  const value = Number.isFinite(velocity)
    ? Math.min(127, Math.max(0, velocity))
    : 100;
  return (
    PIANO_VELOCITY_FLOOR +
    (1 - PIANO_VELOCITY_FLOOR) * Math.pow(value / 127, 1.5)
  );
}

const statusRef = ref<PianoSamplerStatus>("idle");
const errorRef = ref<string | null>(null);

export const pianoSamplerState = {
  status: readonly(statusRef),
  error: readonly(errorRef),
};

type ToneModule = typeof import("tone");
let toneModule: ToneModule | null = null;
let sampler: Sampler | null = null;
let loadToken = 0;
let loadingPromise: Promise<void> | null = null;
let startingPromise: Promise<void> | null = null;
const pendingNotes = new Map<number, number>();

interface ScheduledPianoNote {
  midi: number;
  when: number;
  startTimer: ReturnType<typeof setTimeout> | null;
  cleanupTimer: ReturnType<typeof setTimeout> | null;
  started: boolean;
}
const scheduledByStopId = new Map<string | number, ScheduledPianoNote>();

export function getPianoSamplerStatus(): PianoSamplerStatus {
  return statusRef.value;
}

export function getPianoAudioNow(): number | null {
  if (!toneModule) return null;
  try {
    return toneModule.getContext().rawContext.currentTime;
  } catch {
    return null;
  }
}

function isContextRunning(): boolean {
  if (!toneModule) return false;
  try {
    return toneModule.getContext().state === "running";
  } catch {
    return false;
  }
}

async function ensureTone(): Promise<ToneModule | null> {
  if (toneModule) return toneModule;
  try {
    toneModule = await import("tone");
    return toneModule;
  } catch (err) {
    logger.warn("[PianoSampler] load tone failed: %s", String(err));
    return null;
  }
}

/** 在用户手势后启动 AudioContext；失败返回 false */
export async function ensurePianoContextRunning(): Promise<boolean> {
  const Tone = await ensureTone();
  if (!Tone) return false;
  try {
    if (Tone.getContext().state === "running") return true;
    await Tone.start();
    return Tone.getContext().state === "running";
  } catch (err) {
    logger.warn("[PianoSampler] start audio context failed: %s", String(err));
    return false;
  }
}

function kickContextStart(): void {
  const Tone = toneModule;
  if (!Tone || isContextRunning()) return;
  try {
    void Tone.start().catch((err: unknown) => {
      logger.warn("[PianoSampler] start audio context failed: %s", String(err));
    });
  } catch (err) {
    logger.warn("[PianoSampler] start audio context failed: %s", String(err));
  }
}

async function createSamplerInstance(): Promise<Sampler> {
  const Tone = await ensureTone();
  if (!Tone) throw new Error("tone module unavailable");
  return await new Promise<Sampler>((resolve, reject) => {
    let settled = false;
    let instance: Sampler | null = null;
    instance = new Tone.Sampler({
      urls: { ...PIANO_SAMPLE_URLS },
      baseUrl: pianoSampleBaseUrl(),
      attack: 0,
      release: PIANO_RELEASE_SECONDS,
      onload: () => {
        if (settled || !instance) return;
        settled = true;
        instance.volume.value = PIANO_MASTER_VOLUME_DB;
        instance.toDestination();
        resolve(instance);
      },
      onerror: (error: Error) => {
        if (settled) return;
        settled = true;
        try {
          instance?.dispose();
        } catch {
          // 释放失败不影响错误上报
        }
        reject(error);
      },
    });
  });
}

/** 空闲预加载 / 首次发声时加载；失败自动重试一次，仍失败标记 error */
export function preloadPianoSampler(): Promise<void> {
  if (statusRef.value === "error") return Promise.resolve();
  if (sampler) return Promise.resolve();
  if (loadingPromise) return loadingPromise;
  const token = ++loadToken;
  statusRef.value = "loading";
  errorRef.value = null;
  const promise = (async () => {
    let message = "piano samples failed to load";
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const instance = await createSamplerInstance();
        if (token !== loadToken) {
          try {
            instance.dispose();
          } catch {
            // 已被新的加载取代
          }
          return;
        }
        sampler = instance;
        statusRef.value = "ready";
        return;
      } catch (err) {
        message = err instanceof Error ? err.message : String(err);
        logger.warn(
          "[PianoSampler] load attempt %d failed: %s",
          attempt + 1,
          message,
        );
      }
    }
    if (token !== loadToken) return;
    statusRef.value = "error";
    errorRef.value = message;
  })();
  loadingPromise = promise;
  void promise.finally(() => {
    if (loadingPromise === promise) loadingPromise = null;
  });
  return promise;
}

function triggerAttackNow(midi: number, velocity: number): void {
  if (!sampler) return;
  try {
    sampler.triggerAttack(
      midiToNoteName(midi),
      undefined,
      velocityToGain(velocity),
    );
  } catch (err) {
    logger.warn("[PianoSampler] triggerAttack failed: %s", String(err));
  }
}

function startAndFlush(): Promise<void> {
  if (startingPromise) return startingPromise;
  // 在用户手势调用栈内同步尝试启动 AudioContext（Tone 已预加载时生效）
  kickContextStart();
  const promise = (async () => {
    const running = await ensurePianoContextRunning();
    if (!running) {
      pendingNotes.clear();
      return;
    }
    if (!sampler && statusRef.value !== "error") {
      await preloadPianoSampler();
    }
    if (!sampler || !isContextRunning()) {
      pendingNotes.clear();
      return;
    }
    const entries = Array.from(pendingNotes.entries());
    pendingNotes.clear();
    for (const [midi, velocity] of entries) {
      triggerAttackNow(midi, velocity);
    }
  })();
  startingPromise = promise;
  void promise.finally(() => {
    if (startingPromise === promise) startingPromise = null;
  });
  return promise;
}

export function pianoNoteOn(midi: number, velocity = 100): void {
  if (statusRef.value === "error") return;
  if (!sampler || statusRef.value !== "ready" || !isContextRunning()) {
    pendingNotes.set(midi, velocity);
    void startAndFlush();
    return;
  }
  triggerAttackNow(midi, velocity);
}

export function pianoNoteOff(midi: number): void {
  pendingNotes.delete(midi);
  if (!sampler || !isContextRunning()) return;
  try {
    sampler.triggerRelease(midiToNoteName(midi));
  } catch (err) {
    logger.warn("[PianoSampler] triggerRelease failed: %s", String(err));
  }
}

export function pianoAllNotesOff(): void {
  pendingNotes.clear();
  for (const entry of scheduledByStopId.values()) {
    if (entry.startTimer != null) clearTimeout(entry.startTimer);
    if (entry.cleanupTimer != null) clearTimeout(entry.cleanupTimer);
  }
  scheduledByStopId.clear();
  if (!sampler) return;
  try {
    sampler.releaseAll();
  } catch (err) {
    logger.warn("[PianoSampler] releaseAll failed: %s", String(err));
  }
}

export function pianoStopScheduled(stopId: string | number): void {
  const entry = scheduledByStopId.get(stopId);
  if (!entry) return;
  scheduledByStopId.delete(stopId);
  if (entry.startTimer != null) clearTimeout(entry.startTimer);
  if (entry.cleanupTimer != null) clearTimeout(entry.cleanupTimer);
  if (!sampler || !entry.started) return;
  try {
    // 已排入 AudioContext 的音符立即进入释放
    sampler.triggerRelease(midiToNoteName(entry.midi));
  } catch (err) {
    logger.warn("[PianoSampler] stop scheduled failed: %s", String(err));
  }
}

export function pianoScheduleNote(
  midi: number,
  velocity: number,
  when: number,
  duration: number,
  stopId?: string | number,
): void {
  if (statusRef.value === "error") return;
  if (stopId !== undefined) pianoStopScheduled(stopId);
  if (!sampler || statusRef.value !== "ready" || !isContextRunning()) return;
  const now = getPianoAudioNow();
  if (now == null) return;
  const startAt = Math.max(when, now);
  const noteDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const entry: ScheduledPianoNote = {
    midi,
    when: startAt,
    startTimer: null,
    cleanupTimer: null,
    started: false,
  };
  if (stopId !== undefined) scheduledByStopId.set(stopId, entry);
  const cleanup = () => {
    if (stopId !== undefined && scheduledByStopId.get(stopId) === entry) {
      scheduledByStopId.delete(stopId);
    }
  };
  const fire = () => {
    entry.startTimer = null;
    if (!sampler || !isContextRunning()) {
      cleanup();
      return;
    }
    const audioNow = getPianoAudioNow() ?? startAt;
    const time = Math.max(startAt, audioNow);
    try {
      const name = midiToNoteName(midi);
      const gain = velocityToGain(velocity);
      if (noteDuration > 0) {
        sampler.triggerAttackRelease(name, noteDuration, time, gain);
      } else {
        sampler.triggerAttack(name, time, gain);
      }
      entry.started = true;
    } catch (err) {
      logger.warn("[PianoSampler] schedule note failed: %s", String(err));
      cleanup();
      return;
    }
    if (noteDuration > 0) {
      const remainingMs = Math.max(
        0,
        (startAt + noteDuration - audioNow) * 1000,
      );
      entry.cleanupTimer = setTimeout(() => {
        cleanup();
      }, remainingMs + 1000);
    } else {
      cleanup();
    }
  };
  const leadDelayMs = (startAt - now - PIANO_SCHEDULE_LEAD_SECONDS) * 1000;
  if (leadDelayMs <= 0) {
    fire();
  } else {
    entry.startTimer = setTimeout(fire, leadDelayMs);
  }
}

export function disposePianoSampler(): void {
  loadToken++;
  loadingPromise = null;
  pendingNotes.clear();
  for (const entry of scheduledByStopId.values()) {
    if (entry.startTimer != null) clearTimeout(entry.startTimer);
    if (entry.cleanupTimer != null) clearTimeout(entry.cleanupTimer);
  }
  scheduledByStopId.clear();
  if (sampler) {
    try {
      sampler.releaseAll();
    } catch {
      // 忽略释放失败
    }
    try {
      sampler.dispose();
    } catch {
      // 忽略释放失败
    }
    sampler = null;
  }
  statusRef.value = "idle";
  errorRef.value = null;
}
