import { computed, ref } from "vue";
import { useSamplerService, useScalePlayer } from "@/composables";
import { useSamplerStore } from "@/stores";
import { chordToMidi, type KeyMode } from "./circleOfFifths";
export type PlayingTarget =
  | { kind: "scale"; tonic: string; mode: KeyMode }
  | { kind: "chord"; symbol: string };
export function useCircleAudio() {
  const scalePlayer = useScalePlayer();
  const sampler = useSamplerService();
  const samplerStore = useSamplerStore();
  const playing = ref<PlayingTarget | null>(null);
  const scaleNoteIndex = ref(-1);
  const needsInstrument = ref(false);
  let token = 0;
  const instrumentReady = computed(() => samplerStore.isReady);
  function playScale(tonic: string, mode: KeyMode): void {
    const current = ++token;
    sampler.stopAllNotes();
    playing.value = { kind: "scale", tonic, mode };
    scaleNoteIndex.value = -1;
    void scalePlayer
      .playScale({
        key: tonic,
        mode,
        direction: "both",
        duration: 340,
        onNote: ({ index }) => {
          if (current !== token) return;
          scaleNoteIndex.value = index;
        },
      })
      .then(() => {
        if (current !== token) return;
        playing.value = null;
        scaleNoteIndex.value = -1;
      });
  }
  function playChord(symbol: string): void {
    const midiNotes = chordToMidi(symbol);
    if (!midiNotes.length) return;
    const current = ++token;
    scalePlayer.stopScale();
    const stops = midiNotes.map((midi) => sampler.playNote(midi, 88, 1.4));
    if (stops.every((stop) => stop === null)) {
      needsInstrument.value = true;
      playing.value = null;
      return;
    }
    needsInstrument.value = false;
    playing.value = { kind: "chord", symbol };
    window.setTimeout(() => {
      if (current !== token) return;
      if (playing.value?.kind === "chord") playing.value = null;
    }, 1400);
  }
  function stop(): void {
    token += 1;
    scalePlayer.stopScale();
    sampler.stopAllNotes();
    playing.value = null;
    scaleNoteIndex.value = -1;
  }
  function isPlayingKey(tonic: string, mode: KeyMode): boolean {
    return (
      playing.value?.kind === "scale" &&
      playing.value.tonic === tonic &&
      playing.value.mode === mode
    );
  }
  function isPlayingChord(symbol: string): boolean {
    return playing.value?.kind === "chord" && playing.value.symbol === symbol;
  }
  return {
    playing,
    scaleNoteIndex,
    needsInstrument,
    instrumentReady,
    playScale,
    playChord,
    stop,
    isPlayingKey,
    isPlayingChord,
  };
}
