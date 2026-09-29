import { Key, Note } from "tonal";
import { getKeySignature } from "@/helpers/note";
import { useVstAudio } from "./useVstAudio";
export type ScaleMode = "major" | "minor";
export interface ScalePlayerOptions {
  key?: string;
  startOctave?: number;
  duration?: number;
  direction?: "up" | "down" | "both";
  mode?: ScaleMode;
  // 自定义音阶序列（带八度，如 "C4"）；提供时忽略 key/mode
  notes?: string[];
  onNote?: (info: { note: string; index: number; total: number }) => void;
}
export function useScalePlayer() {
  const vstAudio = useVstAudio();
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
    vstAudio.stopAllNotes();
    // 统一转 midi 并过滤非法值，避免 undefined 溜进 playNote
    const toMidi = (n: string) => Note.midi(n) ?? -1;
    // 自定义序列直接用（视图已含回根音）；key/mode 路径按起始八度拼装并补上方八度根音
    let ascending: number[] = [];
    if (options.notes) {
      ascending = options.notes.map(toMidi).filter((m) => m > 0);
    } else {
      const pcNotes = scaleNotesOf(key, mode);
      const tonic = toMidi(`${pcNotes[0] ?? ""}${startOctave}`);
      if (tonic > 0) {
        ascending = pcNotes
          .map((n) => toMidi(`${n}${startOctave}`))
          .filter((m) => m > 0)
          .map((m) => {
            while (m < tonic) m += 12; // 保证升序（如 B 调音阶的 C 应在上八度）
            return m;
          });
        ascending.push(tonic + 12); // 上方八度回根音
      }
    }
    if (!ascending.length) return;
    const descending = ascending.slice().reverse();
    let notesToPlay: number[];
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
      const midi = notesToPlay[index];
      onNote?.({ note: Note.fromMidi(midi) ?? String(midi), index, total });
      vstAudio.playNote(midi, 80, duration / 1000);
      await sleep(duration);
    }
  }
  function stopScale(): void {
    runToken += 1;
    vstAudio.stopAllNotes();
  }
  return {
    playScale,
    stopScale,
  };
}
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
