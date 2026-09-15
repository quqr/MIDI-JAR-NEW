export type MidiMessage = [number, number, number];
export const getMidiCommand = (m: MidiMessage | number[]): number =>
  m.length > 0 ? (m[0] >> 4) << 4 : 0;
export const getMidiChannel = (m: MidiMessage | number[]): number =>
  m.length > 0 ? (m[0] & 0xf) + 1 : 1;
export const getMidiNote = (m: MidiMessage | number[]): number =>
  m.length > 1 ? (m[1] ?? 0) : 0;
export const getMidiValue = (m: MidiMessage | number[]): number =>
  m.length > 2 ? (m[2] ?? 0) : 0;
export const getMidiMultiWordValue = (m: MidiMessage | number[]): number =>
  m.length > 2 ? m[2] * 128 + (m[1] ?? 0) : 0;
