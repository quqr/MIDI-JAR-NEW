export const SMUFL_GLYPHS = {
  noteWhole: "\u{E1D2}",
  noteHalf: "\u{E1D3}",
  noteQuarter: "\u{E1D5}",
  noteEighth: "\u{E1D7}",
  note16th: "\u{E1D9}",
  note32nd: "\u{E1DB}",
  segno: "\u{E047}",
  coda: "\u{E048}",
  fermata: "\u{E4C0}",
  repeatDots: "\u{E043}",
  restWhole: "\u{E4E3}",
  restHalf: "\u{E4E4}",
  restQuarter: "\u{E4E5}",
  flat: "\u{E260}",
  natural: "\u{E261}",
  sharp: "\u{E262}",
} as const;
export type MusicGlyphName = keyof typeof SMUFL_GLYPHS;
