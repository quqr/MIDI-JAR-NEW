import { Key, Note } from "tonal";
import { getKeySignature } from "@/helpers/note";
import { useSamplerService } from "./useSamplerService";
export type ScaleMode = "major" | "minor";
export interface ScalePlayerOptions {
  key?: string;
  startOctave?: number;
  duration?: number;
  direction?: "up" | "down" | "both";
  mode?: ScaleMode;
  onNote?: (info: { note: string; index: number; total: number }) => void;
}
export function useScalePlayer() {
  const samplerService = useSamplerService();
  let runToken = 0;
  function scaleNotesOf(key: string, mode: ScaleMode): string[] {
    if (mode === "minor") {
      const natural = Key.minorKey(key).natural.scale;
      if (natural.length) return [...natural];
      return [...getKeySignature(key).scale];
    }
    return [...getKeySignature(key).scale];
  }
  async function playScale(options: ScalePlayerOptions = {}): Promise<void> {
    const {
      key = "C",
      startOctave = 4,
      duration = 500,
      direction = "both",
      mode = "major",
      onNote,
    } = options;
    const token = ++runToken;
    samplerService.stopAllNotes();
    const scaleNotes = scaleNotesOf(key, mode);
    if (!scaleNotes.length) return;
    const octave = (note: string) => `${note}${startOctave}`;
    const upNotes = scaleNotes.map(octave);
    const tonicUp = `${scaleNotes[0]}${startOctave + 1}`;
    const ascending = [...upNotes, tonicUp];
    const descending = ascending.slice().reverse();
    let notesToPlay: string[];
    switch (direction) {
      case "up":
        notesToPlay = ascending;
        break;
      case "down":
        notesToPlay = descending;
        break;
      case "both":
      default:
        notesToPlay = [...ascending, ...descending.slice(1)];
        break;
    }
    const total = notesToPlay.length;
    for (let index = 0; index < total; index++) {
      if (token !== runToken) return;
      const note = notesToPlay[index];
      onNote?.({ note, index, total });
      const midi = Note.midi(note);
      samplerService.playNote(midi ?? note, 80, duration / 1000);
      await sleep(duration);
    }
  }
  function stopScale(): void {
    runToken += 1;
    samplerService.stopAllNotes();
  }
  return {
    playScale,
    stopScale,
  };
}
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
