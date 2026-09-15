import {
  ref,
  shallowRef,
  onMounted,
  onUnmounted,
  watch,
  type ComputedRef,
  type Ref,
  type ShallowRef,
} from "vue";
import { createLogger } from "@/utils/logger";
import { MidiFilePlayer } from "../midi/MidiFilePlayer";
import { Recorder } from "../audio/Recorder";
import type { WaterfallEngine } from "../engine/WaterfallEngine";
import type { NoteBlockMode } from "../engine/NoteBlockSystem";
import { PlayerStateMachine } from "../state/PlayerStateMachine";
import type { MidiTrackInfo, ScheduledNote } from "../types";
import {
  createPlaybackStrategy,
  type PlaybackStrategy,
  type EngineRef,
} from "../strategies/modeStrategies";
import { useRealtimeMidi } from "./useRealtimeMidi";
import type { useWaterfallPianoStore } from "../stores/WaterfallPiano";
import { waterfallPianoEvents } from "../events";
import type { DelegateToken } from "@/utils/delegate";
const logger = createLogger("WaterfallMidi");
type WaterfallPianoStore = ReturnType<typeof useWaterfallPianoStore>;
export interface UseWaterfallMidiOptions {
  stateMachine: PlayerStateMachine;
  engineRef: ShallowRef<WaterfallEngine | null>;
  mode: Ref<NoteBlockMode>;
  isPlaying: ComputedRef<boolean>;
  isPaused: ComputedRef<boolean>;
  errorMessage: Ref<string>;
  ensureAudioReady: () => Promise<void>;
  store: WaterfallPianoStore;
}
export function useWaterfallMidi(options: UseWaterfallMidiOptions) {
  const {
    stateMachine,
    engineRef,
    mode,
    isPlaying,
    isPaused,
    errorMessage,
    ensureAudioReady,
    store,
  } = options;
  const contentType = ref<"none" | "recording" | "midi">("none");
  const isRecording = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const fileName = ref("");
  const tracks = ref<MidiTrackInfo[]>([]);
  const selectedTracks = ref<number[]>([]);
  const recorderRef = shallowRef<Recorder | null>(null);
  let player: MidiFilePlayer | null = null;
  let recorder: Recorder | null = null;
  let noteOnToken: DelegateToken | null = null;
  let noteOffToken: DelegateToken | null = null;
  function getStrategy(): PlaybackStrategy | null {
    return createPlaybackStrategy(
      contentType.value,
      player,
      recorder,
      engineRef as EngineRef,
    );
  }
  function onCanvasNoteOn(midi: number, vel: number): void {
    if (isRecording.value && recorder) recorder.recordNoteOn(midi, vel);
  }
  function onCanvasNoteOff(midi: number): void {
    if (isRecording.value && recorder) recorder.recordNoteOff(midi);
  }
  async function onLoadMidi(file: File): Promise<void> {
    if (!player || !stateMachine.canLoadFile) {
      logger.warn(`Cannot load MIDI in state: ${stateMachine.getState()}`);
      return;
    }
    if (!stateMachine.setState("loading")) return;
    try {
      mode.value = "synthesia";
      engineRef.value?.setMode("synthesia");
      await player.loadFile(file);
      fileName.value = file.name;
      contentType.value = "midi";
      duration.value = player.getDuration();
      currentTime.value = 0;
      stateMachine.setState("ready");
    } catch (e) {
      logger.error({ err: e }, "loadFile failed");
      errorMessage.value = e instanceof Error ? e.message : String(e);
      stateMachine.setState("error");
    }
  }
  async function onLoadMusicXml(file: File): Promise<void> {
    if (!player || !stateMachine.canLoadFile) {
      logger.warn(`Cannot load MusicXML in state: ${stateMachine.getState()}`);
      return;
    }
    if (!stateMachine.setState("loading")) return;
    try {
      mode.value = "synthesia";
      engineRef.value?.setMode("synthesia");
      const { parseMusicXml } = await import("../midi/musicXmlParser");
      const result = await parseMusicXml(await file.arrayBuffer());
      player.loadExternalNotes(result.notes, result.durationSec, result.parts);
      tracks.value = result.parts;
      selectedTracks.value = result.parts.map((p) => p.index);
      fileName.value = file.name;
      contentType.value = "midi";
      duration.value = result.durationSec;
      currentTime.value = 0;
      stateMachine.setState("ready");
    } catch (e) {
      logger.error({ err: e }, "loadMusicXml failed");
      errorMessage.value = e instanceof Error ? e.message : String(e);
      stateMachine.setState("error");
    }
  }
  function onToggleRecord(): void {
    if (!recorder) return;
    if (isRecording.value) {
      const notes = recorder.stopRecording();
      isRecording.value = false;
      if (notes.length > 0) {
        contentType.value = "recording";
        duration.value = recorder.getDuration();
      }
      stateMachine.setState("idle");
    } else {
      if (isPlaying.value) onStop();
      if (!stateMachine.setState("recording")) return;
      recorder.startRecording();
      isRecording.value = true;
    }
  }
  async function onPlay(): Promise<void> {
    if (!stateMachine.canPlay) {
      logger.warn(`Cannot play in state: ${stateMachine.getState()}`);
      return;
    }
    await ensureAudioReady();
    const strategy = getStrategy();
    if (strategy) {
      if (isPaused.value) strategy.resumePlayback();
      else strategy.startPlayback();
      engineRef.value?.noteBlockSystemRef.setTransportPlaying(true);
      if (strategy.managesFluid) {
        engineRef.value?.setFluidPaused(false);
      }
    }
    stateMachine.setState("playing");
  }
  function onPause(): void {
    if (!stateMachine.canPause) {
      logger.warn(`Cannot pause in state: ${stateMachine.getState()}`);
      return;
    }
    const strategy = getStrategy();
    strategy?.pausePlayback();
    stateMachine.setState("paused");
    engineRef.value?.noteBlockSystemRef.setTransportPlaying(false);
    if (strategy?.managesFluid) {
      engineRef.value?.setFluidPaused(true);
    }
  }
  function onStop(): void {
    if (!stateMachine.canStop) {
      logger.warn(`Cannot stop in state: ${stateMachine.getState()}`);
      return;
    }
    const strategy = getStrategy();
    strategy?.stopPlayback();
    currentTime.value = 0;
    stateMachine.setState("ready");
    engineRef.value?.stopAllSounds();
    engineRef.value?.noteBlockSystemRef.clearBlocks();
    engineRef.value?.noteBlockSystemRef.setTransportPlaying(false);
    if (strategy?.managesFluid) {
      engineRef.value?.setFluidPaused(true);
    }
  }
  function onSeek(seconds: number): void {
    const strategy = getStrategy();
    strategy?.seekTo(seconds);
    currentTime.value = seconds;
    engineRef.value?.noteBlockSystemRef.setTransportTime(seconds);
  }
  function onSelectTracks(indices: number[]): void {
    selectedTracks.value = indices;
    if (player) {
      player.setSelectedTracks(indices);
      duration.value = player.getDuration();
    }
  }
  function onSetSpeed(speed: number): void {
    store.updateSetting("midiFile", "playbackSpeed", speed);
    if (player) player.setPlaybackSpeed(speed);
  }
  function onToggleLoop(): void {
    const next = !store.settings.midiFile.loop;
    store.updateSetting("midiFile", "loop", next);
    if (player) player.setLoop(next);
  }
  function onEngineInit(): void {
    if (recorder) {
      const saved = recorder.loadFromStorage();
      if (saved.length > 0) {
        recorder.loadNotes(saved);
        duration.value = recorder.getDuration();
      }
    }
  }
  let lastRefSyncTime = 0;
  const REF_SYNC_INTERVAL = 100; // 10Hz
  function throttledProgressSync(current: number, dur: number): void {
    engineRef.value?.noteBlockSystemRef.setTransportTime(current);
    const now = performance.now();
    if (now - lastRefSyncTime >= REF_SYNC_INTERVAL) {
      lastRefSyncTime = now;
      currentTime.value = current;
      if (dur > 0) duration.value = dur;
    }
  }
  onMounted(() => {
    player = new MidiFilePlayer();
    player.setCallbacks({
      onProgress: throttledProgressSync,
      onScheduledNotesReady: (notes) => {
        logger.info(`Scheduled notes ready: ${notes.length}`);
        engineRef.value?.noteBlockSystemRef.scheduleSynthesiaNotes(notes);
      },
      onTracksReady: (t) => {
        tracks.value = t;
        if (selectedTracks.value.length === 0 && t.length > 0) {
          selectedTracks.value = t.map((tr) => tr.index);
        }
      },
      onPlaybackEnd: () => {
        currentTime.value = 0;
        stateMachine.setState("ready");
        engineRef.value?.noteBlockSystemRef.setTransportPlaying(false);
        engineRef.value?.setFluidPaused(true);
      },
      onSyncTime: (time) => {
        logger.debug(`Syncing note blocks to time: ${time.toFixed(2)}s`);
        engineRef.value?.noteBlockSystemRef.syncToTime(time);
      },
    });
    recorder = new Recorder();
    recorderRef.value = recorder;
    recorder.setCallbacks({
      onProgress: throttledProgressSync,
      onScheduledNotesReady: (notes) => {
        engineRef.value?.noteBlockSystemRef.scheduleSynthesiaNotes(notes);
      },
      onPlaybackEnd: () => {
        currentTime.value = 0;
        stateMachine.setState("ready");
        engineRef.value?.noteBlockSystemRef.setTransportPlaying(false);
      },
    });
    useRealtimeMidi(engineRef, recorderRef, isRecording, {
      onSustain: (enabled) => {
        engineRef.value?.setSustain(enabled);
      },
    });
    player.setHandTrackIndices({
      right: store.settings.midiFile.rightHandTrackIdx,
      left: store.settings.midiFile.leftHandTrackIdx,
    });
    noteOnToken = waterfallPianoEvents.onNoteOn.add(({ midi, velocity }) => {
      onCanvasNoteOn(midi, velocity);
    });
    noteOffToken = waterfallPianoEvents.onNoteOff.add(({ midi }) => {
      onCanvasNoteOff(midi);
    });
  });
  watch(
    () => [
      store.settings.midiFile.rightHandTrackIdx,
      store.settings.midiFile.leftHandTrackIdx,
    ],
    ([right, left]) => {
      player?.setHandTrackIndices({ right, left });
    },
  );
  onUnmounted(() => {
    if (noteOnToken) waterfallPianoEvents.onNoteOn.remove(noteOnToken);
    if (noteOffToken) waterfallPianoEvents.onNoteOff.remove(noteOffToken);
    player?.dispose();
    recorder?.dispose();
    player = null;
    recorder = null;
  });
  function getExportSource(): {
    notes: ScheduledNote[];
    durationSec: number;
    fileName: string;
  } | null {
    if (contentType.value !== "midi" || !player) return null;
    const notes = player.getScheduledNotes();
    if (notes.length === 0) return null;
    return {
      notes,
      durationSec: duration.value || player.getDuration(),
      fileName: fileName.value,
    };
  }
  return {
    contentType,
    isRecording,
    currentTime,
    duration,
    fileName,
    tracks,
    selectedTracks,
    getStrategy,
    getExportSource,
    onEngineInit,
    onLoadMidi,
    onLoadMusicXml,
    onToggleRecord,
    onPlay,
    onPause,
    onStop,
    onSeek,
    onSelectTracks,
    onSetSpeed,
    onToggleLoop,
  };
}
