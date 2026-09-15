import { Chord } from "tonal";
type DetectOptions = {
  disabledChords: string[];
};
export function detect(
  source: string[],
  options: Partial<DetectOptions> = {},
): string[] {
  if (source.length === 0) {
    return [];
  }
  const results = Chord.detect(source);
  if (options.disabledChords && options.disabledChords.length > 0) {
    return results.filter((name) => {
      const chord = Chord.get(name);
      const primaryAlias = chord.type ? chord.aliases[0] : "";
      return !options.disabledChords!.includes(primaryAlias);
    });
  }
  return results;
}
export default { detect };
