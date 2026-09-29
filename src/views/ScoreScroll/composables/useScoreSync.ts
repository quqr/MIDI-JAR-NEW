import { computed, onUnmounted, ref, shallowRef, type Ref } from "vue";
import { createLogger } from "@/utils/logger";
import { PerfClock } from "@/views/WaterfallPiano/audio/PerfClock";
import { EventScheduler } from "@/views/WaterfallPiano/audio/EventScheduler";
import { VstSoundEngine } from "@/views/WaterfallPiano/audio/VstSoundEngine";
import {
  beatToSeconds,
  buildBeatXMap,
  buildTempoMapFromMeasures,
  findCurrentMeasureIndex,
  secondsToBeat,
  xAtBeat,
  type BeatXPoint,
  type TempoSegment,
} from "../utils/beatMap";
import type {
  ScoreMeasureInfo,
  ScoreNoteInfo,
  ScoreSystemInfo,
} from "../types";
import type { ScoreTempoMark } from "./useOsmd";
import { PLAYBACK_TAIL_SEC } from "../constants";
const logger = createLogger("useScoreSync");
const MIN_NOTE_DURATION = 0.08; /** 默认发声力度（MusicXML 力度记号暂不参与计算） */
const DEFAULT_VELOCITY = 80;
const FALLBACK_BPM = 120;
interface PlayEvent {
  time: number;
  duration: number;
  midi: number;
}
export interface ScoreSyncViewport {
  scrollToContentX: (x: number, anchorOffsetPx: number) => void;
  scrollToContentY: (y: number) => void;
  getViewportWidth: () => number;
  scrollToStart: () => void;
  syncContentSize: (explicitWidth?: number, explicitHeight?: number) => void;
}
export interface UseScoreSyncOptions {
  viewport: Ref<ScoreSyncViewport | null>;
  scanlinePosition: Ref<number>;
}
export interface ScoreSyncData {
  notes: ScoreNoteInfo[];
  systems: ScoreSystemInfo[];
  measures: ScoreMeasureInfo[];
  tempoMarks: ScoreTempoMark[];
  defaultBpm: number;
  contentWidthPx?: number;
  contentHeightPx?: number;
}
export function useScoreSync(options: UseScoreSyncOptions) {
  const { viewport, scanlinePosition } = options;
  const playbackState = ref<"idle" | "playing" | "paused">("idle");
  const currentTime = ref(0);
  const duration = ref(0);
  const currentMeasureIndex = ref(-1);
  const playheadX = ref(0);
  const playheadY = ref(0);
  const contentHeightPx = ref(0);
  const notes = shallowRef<ScoreNoteInfo[]>([]);
  const notesByX = shallowRef<ScoreNoteInfo[]>([]);
  const systems = shallowRef<ScoreSystemInfo[]>([]);
  const measures = shallowRef<ScoreMeasureInfo[]>([]);
  const clock = new PerfClock();
  const soundEngine = new VstSoundEngine();
  let soundInited = false;
  const tempoMap = shallowRef<TempoSegment[]>([]);
  const beatXMap = shallowRef<BeatXPoint[]>([]);
  let rafId = 0;
  const LOOKAHEAD_SEC = 0.15;
  let lookaheadActive = false;
  let audioAnchor: { clockPos: number; audioTime: number } | null = null;
  function reanchorAudio(): void {
    const now = soundEngine.getAudioNow?.() ?? null;
    audioAnchor =
      now == null ? null : { clockPos: clock.getPosition(), audioTime: now };
    lookaheadActive = audioAnchor != null;
  }
  function audioTimeFor(clockPos: number): number {
    return (
      audioAnchor!.audioTime +
      (clockPos - audioAnchor!.clockPos) / clock.getRate()
    );
  }
  const scheduler = new EventScheduler<PlayEvent>({
    onTrigger: (ev) => {
      if (!soundInited) {
        soundInited = true;
        void soundEngine.init();
      }
      const when =
        lookaheadActive && audioAnchor ? audioTimeFor(ev.time) : null;
      if (when != null && ev.duration > 0) {
        soundEngine.scheduleNote?.(
          ev.midi,
          DEFAULT_VELOCITY,
          Math.max(when, audioAnchor!.audioTime),
          ev.duration,
        );
      } else {
        soundEngine.noteOn(ev.midi, DEFAULT_VELOCITY);
      }
    },
    onRelease: (ev) => {
      if (!lookaheadActive) soundEngine.noteOff(ev.midi);
    },
  });
  function rebuildTimeline(
    tempoMarks: ScoreTempoMark[],
    defaultBpm: number,
  ): void {
    tempoMap.value = buildTempoMapFromMeasures(
      tempoMarks.map((m) => ({ startBeat: m.beat, bpm: m.bpm })),
      defaultBpm > 0 ? defaultBpm : FALLBACK_BPM,
    );
    beatXMap.value = buildBeatXMap(notes.value, measures.value);
    const events: PlayEvent[] = notes.value.map((n) => {
      const secPerBeat = 60 / bpmAt(n.beat);
      return {
        time: beatToSeconds(tempoMap.value, n.beat),
        duration: Math.max(MIN_NOTE_DURATION, n.durationBeats * secPerBeat),
        midi: n.midi,
      };
    });
    events.sort((a, b) => a.time - b.time);
    scheduler.setNotes(events);
    const last = measures.value[measures.value.length - 1];
    const lastNote = notes.value[notes.value.length - 1];
    const endBeat =
      lastNote != null
        ? Math.max(
            last ? last.endBeat : 0,
            lastNote.beat + lastNote.durationBeats,
          )
        : last
          ? last.endBeat
          : 0;
    duration.value = beatToSeconds(tempoMap.value, endBeat) + PLAYBACK_TAIL_SEC;
    currentTime.value = clock.getPosition();
    logger.info(
      `播放时间轴已重建: ${events.length} 个音符事件, ${beatXMap.value.length} 个拍→X 采样, 时长 ${duration.value.toFixed(1)}s`,
    );
  }
  function bpmAt(beat: number): number {
    let bpm = FALLBACK_BPM;
    for (const seg of tempoMap.value) {
      if (seg.startBeat <= beat) bpm = seg.bpm;
      else break;
    }
    return bpm;
  }
  let lastTimeEmit = -1;
  /** 取与播放位置 x 最近音符的 y（用于垂直居中跟随） */
  function yAtX(x: number): number {
    const arr = notesByX.value;
    if (arr.length === 0) return 0;
    let lo = 0;
    let hi = arr.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid]!.x < x) lo = mid + 1;
      else hi = mid;
    }
    const a = arr[lo]!;
    const b = arr[Math.max(0, lo - 1)]!;
    return Math.abs(a.x - x) <= Math.abs(b.x - x) ? a.y : b.y;
  }
  function tickFrame(): void {
    const t = clock.getPosition();
    if (t - lastTimeEmit >= 0.1) {
      currentTime.value = t;
      lastTimeEmit = t;
    }
    scheduler.tick(lookaheadActive ? t + LOOKAHEAD_SEC : t);
    if (duration.value > 0 && t >= duration.value) {
      onEnd();
      return;
    }
    const beat = secondsToBeat(tempoMap.value, t);
    currentMeasureIndex.value = findCurrentMeasureIndex(measures.value, beat);
    const x = xAtBeat(beatXMap.value, beat);
    playheadX.value = x;
    playheadY.value = yAtX(x);
    const vp = viewport.value;
    if (vp) {
      const anchor = (vp.getViewportWidth() * scanlinePosition.value) / 100;
      vp.scrollToContentX(x, anchor);
      vp.scrollToContentY(playheadY.value);
    }
    if (playbackState.value === "playing") {
      rafId = requestAnimationFrame(tickFrame);
    }
  }
  function startLoop(): void {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tickFrame);
  }
  function onEnd(): void {
    playbackState.value = "idle";
    cancelAnimationFrame(rafId);
    clock.pause();
  }
  function play(): void {
    if (duration.value <= 0) return;
    if (playbackState.value === "playing") return;
    if (playbackState.value === "paused") {
      clock.start();
    } else {
      if (clock.getPosition() >= duration.value) {
        seek(0);
      } else {
        scheduler.seek(clock.getPosition());
      }
      clock.start();
    }
    reanchorAudio();
    playbackState.value = "playing";
    startLoop();
  }
  function pause(): void {
    if (playbackState.value !== "playing") return;
    clock.pause();
    playbackState.value = "paused";
    cancelAnimationFrame(rafId);
    soundEngine.cancelScheduledNotes?.();
    scheduler.seek(clock.getPosition());
  }
  function stop(): void {
    if (playbackState.value === "playing") {
      clock.pause();
    }
    playbackState.value = "idle";
    cancelAnimationFrame(rafId);
    scheduler.seek(0);
    scheduler.reset();
    soundEngine.cancelScheduledNotes?.();
  }
  function seek(seconds: number): void {
    if (duration.value <= 0) return;
    const s = Math.max(0, Math.min(duration.value, seconds));
    clock.seek(s);
    currentTime.value = s;
    lastTimeEmit = s;
    scheduler.seek(s);
    const beat = secondsToBeat(tempoMap.value, s);
    currentMeasureIndex.value = findCurrentMeasureIndex(measures.value, beat);
    const x = xAtBeat(beatXMap.value, beat);
    playheadX.value = x;
    playheadY.value = yAtX(x);
    const vp = viewport.value;
    if (vp) {
      const anchor = (vp.getViewportWidth() * scanlinePosition.value) / 100;
      vp.scrollToContentX(x, anchor);
      vp.scrollToContentY(playheadY.value);
    }
    soundEngine.cancelScheduledNotes?.();
    reanchorAudio();
  }
  function setScoreData(payload: ScoreSyncData): void {
    stop();
    clock.stop();
    notes.value = payload.notes;
    notesByX.value = [...payload.notes].sort((a, b) => a.x - b.x);
    systems.value = payload.systems;
    measures.value = payload.measures;
    rebuildTimeline(payload.tempoMarks, payload.defaultBpm);
    lastTimeEmit = -1;
    currentMeasureIndex.value = -1;
    playheadX.value = 0;
    contentHeightPx.value = payload.contentHeightPx ?? 0;
    viewport.value?.syncContentSize(
      payload.contentWidthPx,
      payload.contentHeightPx,
    );
    viewport.value?.scrollToStart();
  }
  function clearScore(): void {
    stop();
    notes.value = [];
    notesByX.value = [];
    systems.value = [];
    measures.value = [];
    duration.value = 0;
    currentTime.value = 0;
    lastTimeEmit = -1;
    currentMeasureIndex.value = -1;
    playheadX.value = 0;
    contentHeightPx.value = 0;
    viewport.value?.scrollToStart();
  }
  onUnmounted(() => {
    cancelAnimationFrame(rafId);
    clock.stop();
  });
  const progress = computed(() => {
    if (duration.value <= 0) return 0;
    return Math.min(1, currentTime.value / duration.value);
  });
  return {
    playbackState,
    currentTime,
    duration,
    progress,
    currentMeasureIndex,
    playheadX,
    playheadY,
    contentHeightPx,
    tempoMap,
    beatXMap,
    play,
    pause,
    stop,
    seek,
    setScoreData,
    clearScore,
  };
}
