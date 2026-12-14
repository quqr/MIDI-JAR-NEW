import type { SpelledPitch, SpelledPitchClass } from "../../model/pitch";
import {
  pitchClassEquals,
  spelledPitchEquals,
  writtenInterval,
} from "../../model/pitch";
import { chordToneSpellings } from "../../model/chord";
import type { AnalysisNote } from "../analysis/types";
import type { VoiceId } from "../../model/ids";

/**
 * 属和声的实写运动事实（运动、解决、实写七和弦读取）。
 * 来源：SATB-Master `harmony/facts/dominantMotion.ts`。
 *
 * 源文件 459 行，在本项目格式化后会越过 500 行上限，因此按语义拆成三层：
 * - 本文件：纯运动/解决判定（不依赖切片结构）；
 * - `dominantSeventhReading`：实写属七和弦的读取与两类未完成低音解决；
 * - `dominantContext`：小调语境的属、九音与增六语境。
 * `facts/dominantMotion` 只作为 re-export 入口，调用方路径不变。
 */

export const dominantSixthInnerVoices = ["alto", "tenor"] as const;
export const dominantSixthLowerVoices = ["alto", "tenor", "bass"] as const;

export type Voicing = Readonly<Partial<Record<VoiceId, AnalysisNote>>>;

/** 属七的内声部（三音=导音、七音）保持原起奏 id 且未变音，才视为同一属七延续。 */
export function continuesWrittenDominantSeventh(
  previous: Voicing,
  source: Voicing,
  root: SpelledPitchClass,
) {
  const { soprano, alto, tenor, bass } = previous;
  if (
    !soprano ||
    !alto ||
    !tenor ||
    !bass ||
    bass.id !== source.bass?.id ||
    [soprano, alto, tenor, bass].some((note) => note.nonChordToneRole) ||
    !pitchClassEquals(bass.pitch, root)
  )
    return false;
  const [, third, fifth, seventh] = chordToneSpellings(root, "dominant7");
  return (
    (pitchClassEquals(soprano.pitch, root) ||
      pitchClassEquals(soprano.pitch, fifth)) &&
    ((pitchClassEquals(alto.pitch, third) &&
      pitchClassEquals(tenor.pitch, seventh)) ||
      (pitchClassEquals(alto.pitch, seventh) &&
        pitchClassEquals(tenor.pitch, third))) &&
    Boolean(
      source.alto &&
      source.tenor &&
      spelledPitchEquals(alto.pitch, source.alto.pitch) &&
      spelledPitchEquals(tenor.pitch, source.tenor.pitch),
    )
  );
}

export function movesToWrittenTone(
  from: SpelledPitch,
  to: SpelledPitch,
  target: SpelledPitchClass,
  diatonicSteps: number,
  semitones?: number,
) {
  if (!pitchClassEquals(to, target)) return false;
  const motion = writtenInterval(from, to);
  return (
    motion.diatonicSteps === diatonicSteps &&
    (semitones === undefined || motion.semitones === semitones)
  );
}

export function resolvesDominantInnerVoice(
  from: SpelledPitch | undefined,
  to: SpelledPitch | undefined,
  leadingTone: SpelledPitchClass,
  seventh: SpelledPitchClass,
  tonic: SpelledPitchClass,
  third: SpelledPitchClass,
  tonicFifth?: SpelledPitchClass,
) {
  if (!from || !to) return false;
  if (pitchClassEquals(from, leadingTone)) {
    return (
      movesToWrittenTone(from, to, tonic, 1, 1) ||
      leadingToneDescendsToTonicFifth(from, to, leadingTone, tonicFifth)
    );
  }
  return (
    pitchClassEquals(from, seventh) && movesToWrittenTone(from, to, third, -1)
  );
}

/** 三音上的导音下行到主音五音（下三度级进），属七省略五音时的合法解决。 */
export function leadingToneDescendsToTonicFifth(
  from: SpelledPitch | undefined,
  to: SpelledPitch | undefined,
  leadingTone: SpelledPitchClass,
  tonicFifth: SpelledPitchClass | undefined,
) {
  return Boolean(
    from &&
    to &&
    tonicFifth &&
    pitchClassEquals(from, leadingTone) &&
    movesToWrittenTone(from, to, tonicFifth, -2, -4),
  );
}
