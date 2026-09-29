import { Chord, Key, Note } from "tonal";
export type AccidentalPreference = "flat" | "sharp";
export type KeyMode = "major" | "minor";
const SHARP_TO_FLAT: Record<string, string> = {
  "C#": "Db",
  "D#": "Eb",
  "F#": "Gb",
  "G#": "Ab",
  "A#": "Bb",
};
const FLAT_TO_SHARP: Record<string, string> = {
  Db: "C#",
  Eb: "D#",
  Gb: "F#",
  Ab: "G#",
  Bb: "A#",
};
export function preferSpelling(
  note: string,
  preference: AccidentalPreference,
): string {
  const map = preference === "flat" ? SHARP_TO_FLAT : FLAT_TO_SHARP;
  return map[note] ?? note;
}
export const FIFTHS_OFFSETS = [0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1];
export const POSITION_COUNT = FIFTHS_OFFSETS.length;
export type KeySelection = { position: number; mode: KeyMode };
export const SECTOR_ANGLE = 360 / POSITION_COUNT;
export const START_ANGLE = -90;
export function positionToAngle(position: number): number {
  return START_ANGLE + position * SECTOR_ANGLE;
}
export function angleToPosition(angle: number): number {
  const raw = Math.round((angle - START_ANGLE) / SECTOR_ANGLE);
  return ((raw % POSITION_COUNT) + POSITION_COUNT) % POSITION_COUNT;
}
export type CircleKey = {
  position: number;
  fifths: number;
  angle: number;
  majorTonic: string;
  majorAlteration: number;
  minorTonic: string;
  minorAlteration: number;
  signatureCount: number;
  signatureAccidentals: "sharp" | "flat" | "natural";
};
const SHARP_GLYPH = "♯";
const FLAT_GLYPH = "♭";
export function buildCircleData(): CircleKey[] {
  return FIFTHS_OFFSETS.map((fifths, position) => {
    const majorTonic = Note.transposeFifths("C", fifths);
    const majorKey = Key.majorKey(majorTonic);
    const minorTonic = majorKey.minorRelative;
    const minorKey = Key.minorKey(minorTonic);
    const alteration = majorKey.alteration;
    const signatureCount = Math.abs(alteration);
    return {
      position,
      fifths,
      angle: positionToAngle(position),
      majorTonic,
      majorAlteration: alteration,
      minorTonic,
      minorAlteration: minorKey.alteration,
      signatureCount,
      signatureAccidentals:
        signatureCount === 0 ? "natural" : alteration > 0 ? "sharp" : "flat",
    };
  });
}
export function signatureText(key: CircleKey): string {
  if (key.signatureCount === 0) return "0";
  const glyph = key.signatureAccidentals === "sharp" ? SHARP_GLYPH : FLAT_GLYPH;
  return `${key.signatureCount}${glyph}`;
}
export function tonicOf(key: CircleKey, mode: KeyMode): string {
  return mode === "major" ? key.majorTonic : key.minorTonic;
}
export function keyDisplayName(tonic: string, mode: KeyMode): string {
  return mode === "minor" ? `${tonic}m` : tonic;
}
export function findPosition(
  circle: readonly CircleKey[],
  tonic: string,
  mode: KeyMode,
): number {
  const chroma = Note.chroma(tonic);
  const index = circle.findIndex(
    (key) => Note.chroma(tonicOf(key, mode)) === chroma,
  );
  return index >= 0 ? index : 0;
}
export type DiatonicChord = {
  roman: string;
  symbol: string;
  quality: string;
};
const LOWERCASE_QUALITIES = new Set([
  "Minor",
  "Diminished",
  "Half Diminished",
  "Augmented",
]);
const QUALITY_MARKS: Record<string, string> = {
  Diminished: "°",
  "Half Diminished": "ø",
  Augmented: "+",
};
export function toRomanNumerals(
  triads: readonly string[],
  grades: readonly string[],
): DiatonicChord[] {
  return triads.map((symbol, index) => {
    const grade = grades[index] ?? "";
    const quality = Chord.get(symbol).quality;
    const numeral = LOWERCASE_QUALITIES.has(quality)
      ? grade.toLowerCase()
      : grade;
    return {
      roman: `${numeral}${QUALITY_MARKS[quality] ?? ""}`,
      symbol,
      quality,
    };
  });
}
export function getDiatonicChords(
  tonic: string,
  mode: KeyMode,
): DiatonicChord[] {
  if (mode === "major") {
    const key = Key.majorKey(tonic);
    return toRomanNumerals(key.triads, key.grades);
  }
  const natural = Key.minorKey(tonic).natural;
  return toRomanNumerals(natural.triads, natural.grades);
}
export function getScaleNotes(tonic: string, mode: KeyMode): string[] {
  return mode === "major"
    ? [...Key.majorKey(tonic).scale]
    : [...Key.minorKey(tonic).natural.scale];
}
/**
 * 罗马数字内环映射：以选中调各级自然三和弦的根音 chroma 定位到轮盘位置。
 * 非自然音级的位置无键，轮盘留白。
 */
export function buildNumeralMap(
  circle: readonly CircleKey[],
  tonic: string,
  mode: KeyMode,
): Record<number, string> {
  const map: Record<number, string> = {};
  for (const chord of getDiatonicChords(tonic, mode)) {
    const rootChroma = Note.chroma(Chord.get(chord.symbol).tonic ?? "");
    if (rootChroma == null) continue;
    const slot = circle.find(
      (key) => Note.chroma(tonicOf(key, mode)) === rootChroma,
    );
    if (slot) map[slot.position] = chord.roman;
  }
  return map;
}
export type RelationKind = "dominant" | "subdominant" | "relative" | "parallel";
export type KeyRelation = {
  kind: RelationKind;
  tonic: string;
  mode: KeyMode;
  position: number;
};
export const RELATION_ORDER: RelationKind[] = [
  "dominant",
  "subdominant",
  "relative",
  "parallel",
];
export function buildRelations(
  circle: readonly CircleKey[],
  selection: { position: number; mode: KeyMode },
): KeyRelation[] {
  const slot = circle[selection.position];
  const { mode } = selection;
  const tonic = tonicOf(slot, mode);
  const opposite: KeyMode = mode === "major" ? "minor" : "major";
  const candidates: { kind: RelationKind; tonic: string; mode: KeyMode }[] = [
    { kind: "dominant", tonic: Note.transposeFifths(tonic, 1), mode },
    { kind: "subdominant", tonic: Note.transposeFifths(tonic, -1), mode },
    {
      kind: "relative",
      tonic: tonicOf(slot, opposite),
      mode: opposite,
    },
    { kind: "parallel", tonic, mode: opposite },
  ];
  return candidates.map((candidate) => ({
    ...candidate,
    position: findPosition(circle, candidate.tonic, candidate.mode),
  }));
}
export type TransposedToken = {
  input: string;
  output: string | null;
  valid: boolean;
};
export function parseProgression(input: string): string[] {
  return input
    .split(/[\s,|]+/)
    .map((token) => token.trim())
    .filter(Boolean);
}
export function transposeProgression(
  input: string,
  fromTonic: string,
  toTonic: string,
  preference: AccidentalPreference = "flat",
): TransposedToken[] {
  const interval = Note.distance(fromTonic, toTonic);
  return parseProgression(input).map((token) => {
    const chord = Chord.get(token);
    if (chord.empty || !chord.tonic || !interval) {
      return { input: token, output: null, valid: false };
    }
    const rootPart = chord.symbol.split("/")[0];
    const suffix = rootPart.slice(chord.tonic.length);
    const root = preferSpelling(
      Note.transpose(chord.tonic, interval),
      preference,
    );
    const bass = chord.bass
      ? `/${preferSpelling(Note.transpose(chord.bass, interval), preference)}`
      : "";
    return { input: token, output: `${root}${suffix}${bass}`, valid: true };
  });
}
export function noteToPlayableMidi(note: string, octave = 4): number {
  const midi = Note.midi(`${note}${octave}`);
  if (midi != null) return midi;
  const chroma = Note.chroma(note);
  if (chroma == null) return 60;
  return (octave + 1) * 12 + chroma;
}
export function voiceNotesToMidi(
  notes: readonly string[],
  startOctave = 4,
): number[] {
  let octave = startOctave;
  let previousChroma = -1;
  return notes.map((name) => {
    const chroma = Note.chroma(name) ?? 0;
    if (previousChroma >= 0 && chroma <= previousChroma) octave += 1;
    previousChroma = chroma;
    return noteToPlayableMidi(name, octave);
  });
}
export function chordToMidi(symbol: string, startOctave = 3): number[] {
  const chord = Chord.get(symbol);
  if (chord.empty) return [];
  return voiceNotesToMidi(chord.notes, startOctave);
}
