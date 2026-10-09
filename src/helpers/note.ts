import { Key, Note, Range } from "tonal";
export type KeySignatureConfig = {
  alteration: number;
  tonic: string;
  notes: readonly string[];
  scale: readonly string[];
};
export const NOTE_NAMES = [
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
const REGEX_FLAT = /b/g;
const REGEX_SHARP = /#/g;
const FLAT = "♭";
const SHARP = "♯";
const getKeySignatureNotes = (scale: string[], useSharps = false) => {
  const scaleChromas = scale.map(Note.chroma);
  const range = Range.chromatic(["C4", "B4"], {
    sharps: useSharps,
    pitchClass: true,
  }).map((note, chroma) => {
    const noteInScale = scaleChromas.indexOf(chroma);
    return noteInScale > -1 ? scale[noteInScale] : note;
  });
  return range;
};
export const getKeySignature = (
  note: string,
  useSharps = false,
): KeySignatureConfig => {
  let majorKey = Key.majorKey(note);
  if (!majorKey.tonic) {
    majorKey = Key.majorKey("C");
  }
  if (majorKey.alteration > 7) {
    majorKey = Key.majorKey(
      Note.transposeFifths(
        majorKey.tonic,
        ~~((majorKey.alteration + 12) / 12) * -12,
      ),
    );
  }
  if (majorKey.alteration < -7) {
    majorKey = Key.majorKey(
      Note.transposeFifths(
        majorKey.tonic,
        ~~((majorKey.alteration - 12) / 12) * -12,
      ),
    );
  }
  const sharps =
    majorKey.alteration === 0 ? useSharps : majorKey.alteration > 0;
  const scale = [...majorKey.scale];
  const notes = getKeySignatureNotes(scale, sharps);
  return {
    alteration: majorKey.alteration,
    tonic: majorKey.tonic,
    notes,
    scale,
  };
};
export const getNoteInKeySignature = (
  note: string,
  keySignatureNotes?: readonly string[],
) => {
  const chroma = Note.chroma(note);
  if (chroma !== undefined && keySignatureNotes && keySignatureNotes[chroma]) {
    return Note.enharmonic(note, keySignatureNotes[chroma]);
  }
  return note;
};
export const formatSharpsFlats = (str: string) =>
  str ? str.replace(REGEX_FLAT, FLAT).replace(REGEX_SHARP, SHARP) : str;

const SEMITONES_BY_LETTER: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

/** midi → 音名（含八度，如 "C#4"）；负数或非有限值返回 null。全项目唯一实现。 */
export function midiToNoteName(midi: number): string | null {
  if (!Number.isFinite(midi) || midi < 0) return null;
  const rounded = Math.round(midi);
  const octave = Math.floor(rounded / 12) - 1;
  const pitchClass = ((rounded % 12) + 12) % 12;
  return `${NOTE_NAMES[pitchClass]}${octave}`;
}

/** midi → 无八度音名（如 "C#"）；八度折叠为 0-11。 */
export function midiToPitchClass(midi: number): string {
  return NOTE_NAMES[((midi % 12) + 12) % 12];
}

/**
 * 音名（含八度，支持 # 与 b，如 "C#4" / "Bb2"）→ midi；不匹配返回 null。
 * 与 `useVstAudio.toMidiNumber` 的解析规则一致。
 */
export function noteNameToMidi(name: string): number | null {
  const match = /^([A-G])([#b]*)(-?\d+)$/.exec(name.trim());
  if (!match) return null;
  const base = SEMITONES_BY_LETTER[match[1]];
  if (base === undefined) return null;
  let pitchClass = base;
  for (const c of match[2]) {
    pitchClass += c === "#" ? 1 : -1;
  }
  return (parseInt(match[3], 10) + 1) * 12 + pitchClass;
}
