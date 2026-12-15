import {
  chordIdentityInversion,
  primaryHarmonyInterpretation,
  romanDegreeLabel,
  type ChordIdentity,
  type HarmonyInterpretation,
  type ScaleDegree,
} from "../../../model/chord";
import {
  formatSpelledPitch,
  keyEquals,
  normalizePitchClassNumber,
  pitchClassEquals,
  type SpelledPitchClass,
  type WrittenInterval,
} from "../../../model/pitch";
import {
  VOICE_DEFAULT_NAMES,
  VOICE_ORDER,
  type VoiceId,
} from "../../../model/ids";
import type {
  AnalysisChord,
  AnalysisNote,
  HarmonyAnalysis,
} from "../../analysis/types";
import type {
  DiagnosticEvidence,
  DiagnosticSubjects,
  DiagnosticTraceEntry,
  RuleDiagnostic,
  RuleEvaluation,
} from "../definitions";
import { keyAtTick } from "../../analysis/slices";
import type { HarmonyRuleContext } from "../context/createRuleContext";

/**
 * 规则诊断与和声标签的公共构造器。
 * 来源：SATB-Master `harmony/rules/helpers/core.ts`。
 *
 * 与源的差别（唯一一处）：源用 `domain/chords.ts` 的 `formatChordIdentity`
 * 产出罗马数字名称；那套格式化模块尚未移植，这里用等价的最小实现
 * （级数 + 变音 + 性质 + 转位数字），证据标签可读且稳定。
 * M3 做 parity 时若规则消息依赖完整格式化，再整体移植 `chords.ts`。
 */

const ROMAN_LOWERCASE: Readonly<Record<ScaleDegree, string>> = Object.freeze({
  1: "i",
  2: "ii",
  3: "iii",
  4: "iv",
  5: "v",
  6: "vi",
  7: "vii",
});

const ALTERATION_MARKS: Readonly<Record<number, string>> = Object.freeze({
  [-2]: "𝄫",
  [-1]: "♭",
  [0]: "",
  [1]: "♯",
  [2]: "𝄪",
});

const INVERSION_FIGURES: Readonly<Record<number, string>> = Object.freeze({
  0: "",
  1: "6",
  2: "64",
  3: "43",
});

function qualitySuffix(chord: ChordIdentity) {
  if (chord.structure.kind !== "tertian") return "";
  const quality = chord.structure.quality;
  switch (quality) {
    case "major":
      return "";
    case "minor":
      return "";
    case "diminished":
      return "°";
    case "augmented":
      return "+";
    case "dominant7":
    case "major7":
    case "minor7":
      return "7";
    case "halfDiminished7":
      return "ø7";
    case "diminished7":
      return "°7";
  }
}

/** 小写化仅针对小三和弦与减三和弦，保持与教材记法一致。 */
function romanDegreeText(chord: ChordIdentity, degree: ScaleDegree) {
  const quality =
    chord.structure.kind === "tertian" ? chord.structure.quality : "major";
  const lowercase = quality === "minor" || quality === "diminished";
  return lowercase ? ROMAN_LOWERCASE[degree] : romanDegreeLabel(degree);
}

function romanFor(chord: ChordIdentity, interpretation: HarmonyInterpretation) {
  const degree =
    romanDegreeText(chord, interpretation.degree) +
    (ALTERATION_MARKS[interpretation.degreeAlteration] ?? "") +
    qualitySuffix(chord) +
    (INVERSION_FIGURES[chordIdentityInversion(chord)] ?? "");
  const target = interpretation.appliedTarget;
  return target ? `${degree}/${romanDegreeLabel(target.degree)}` : degree;
}

/** 和弦的罗马数字名称；没有语义时与源一样退回 `?`。 */
export function chordLabel(chord: AnalysisChord) {
  const semantics = chord.semantics;
  if (!semantics) return "?";
  const primary = primaryHarmonyInterpretation(semantics);
  return romanFor(chord.identity, primary);
}

/** 将规则诊断数组封装为 RuleEvaluation 对象。 */
export function evaluation(diagnostics: RuleDiagnostic[]): RuleEvaluation {
  return { diagnostics };
}

/** 构造标准化、结构化的 RuleDiagnostic 规则诊断对象。 */
export function diagnostic(
  ruleId: string,
  tick: number,
  endTick: number,
  voiceIds: VoiceId[],
  notes: readonly AnalysisNote[],
  title: string,
  message: string,
  options: {
    chordIds?: string[];
    messageKey?: string;
    params?: Record<string, string | number | boolean>;
    evidence?: DiagnosticEvidence[];
    confidence?: number;
    severityCap?: RuleDiagnostic["severityCap"];
    pairMotion?: RuleDiagnostic["pairMotion"];
    motionSameHarmony?: boolean;
    melodyTransitionId?: string;
    sliceTransitionId?: string;
    causeRefs?: string[];
    coverageRefs?: string[];
    subjects?: DiagnosticSubjects;
    trace?: DiagnosticTraceEntry[];
  } = {},
): RuleDiagnostic {
  return {
    ruleId,
    source: "builtin",
    tick,
    endTick,
    voiceIds,
    noteIds: notes.map((note) => note.id),
    chordIds: options.chordIds ?? [],
    title,
    message,
    messageKey: options.messageKey ?? ruleId,
    params: options.params ?? {},
    evidence: options.evidence ?? [],
    confidence: options.confidence ?? 1,
    ...(options.severityCap && { severityCap: options.severityCap }),
    ...(options.pairMotion && { pairMotion: options.pairMotion }),
    ...(options.melodyTransitionId !== undefined && {
      melodyTransitionId: options.melodyTransitionId,
    }),
    ...(options.sliceTransitionId !== undefined && {
      sliceTransitionId: options.sliceTransitionId,
    }),
    ...(options.motionSameHarmony !== undefined && {
      motionSameHarmony: options.motionSameHarmony,
    }),
    causeRefs: options.causeRefs,
    coverageRefs: options.coverageRefs,
    subjects: options.subjects,
    trace: options.trace,
  };
}

/** 将半音值归一化为 [0, 11] 范围内的音高类。 */
export function pitchClass(value: number) {
  return normalizePitchClassNumber(value);
}

/** 将音程半音差归一化为 [0, 11] 范围内的模 12 音程。 */
export function intervalMod12(value: number) {
  return normalizePitchClassNumber(value);
}

/** 判断拼写音程是否为指定半音数的五度音程（自然音阶距离为 4）。 */
export function isWrittenFifth(interval: WrittenInterval, semitones: number) {
  return (
    Math.abs(interval.diatonicSteps) % 7 === 4 &&
    intervalMod12(interval.semitones) === semitones
  );
}

export function isPerfectFifth(interval: WrittenInterval) {
  return isWrittenFifth(interval, 7);
}

export function isDiminishedFifth(interval: WrittenInterval) {
  return isWrittenFifth(interval, 6);
}

/**
 * 取得声部显示名：用户改过轨道名就用改名，否则用默认中文名。
 * 目标会话默认把轨道名存成声部标识，直接取用会得到 `soprano`；
 * 源项目的默认轨道名就是中文，所以这里对「名字仍等于标识」的情况回落。
 */
export function voiceName(analysis: HarmonyAnalysis, voiceId: VoiceId) {
  const track = analysis.project.tracks.find((item) => item.id === voiceId);
  return track && track.name !== voiceId
    ? track.name
    : VOICE_DEFAULT_NAMES[voiceId];
}

/** 音符维度的诊断悬停证据。 */
export function noteEvidence(
  note: AnalysisNote,
  label = "音符",
): DiagnosticEvidence {
  return {
    kind: "note",
    id: note.id,
    label,
    value: formatSpelledPitch(note.pitch),
  };
}

/** 和弦维度的诊断悬停证据。 */
export function chordEvidence(chord: AnalysisChord): DiagnosticEvidence {
  return {
    kind: "chord",
    id: chord.id,
    label: "和弦",
    value: chordLabel(chord),
  };
}

/** 拼写音程的可读中文名（如「纯5度」「小3度」）与增减标记。 */
export function intervalName(interval: WrittenInterval) {
  const diatonic = Math.abs(interval.diatonicSteps);
  const semitones = Math.abs(interval.semitones);
  const simpleIndex = diatonic % 7;
  const octaveCount = Math.floor(diatonic / 7);
  const number = diatonic + 1;
  const baseSemitones = [0, 2, 4, 5, 7, 9, 11][simpleIndex] + octaveCount * 12;
  const difference = semitones - baseSemitones;
  const perfectClass = [0, 3, 4].includes(simpleIndex);
  const quality = perfectClass
    ? difference === 0
      ? "纯"
      : difference > 0
        ? "增"
        : "减"
    : difference === 0
      ? "大"
      : difference === -1
        ? "小"
        : difference > 0
          ? "增"
          : "减";
  const altered = quality === "增" || quality === "减";
  const alterationCount =
    quality === "减" && !perfectClass ? -difference - 1 : Math.abs(difference);
  const prefix =
    !altered || alterationCount < 2
      ? ""
      : alterationCount === 2
        ? "倍"
        : `${alterationCount}重`;
  return {
    number,
    quality,
    label: `${prefix}${quality}${number}度`,
    altered,
  };
}

/** 音符的书写音高是否落在给定音高类集合内。 */
export function hasExactPitch(
  note: AnalysisNote,
  spellings: readonly SpelledPitchClass[],
) {
  return spellings.some((tone) => pitchClassEquals(note.pitch, tone));
}

/** 按声部顺序取出切片中活跃（非休止）的音符。 */
export function activeNotes(slice: HarmonyAnalysis["slices"][number]) {
  return VOICE_ORDER.map((voiceId) => ({
    voiceId,
    note: slice.notes[voiceId],
  })).filter((item): item is { voiceId: VoiceId; note: AnalysisNote } =>
    Boolean(item.note),
  );
}

/** 和弦转位（0 为原位）。 */
export function chordInversion(chord: AnalysisChord) {
  return chordIdentityInversion(chord.identity);
}

/** 一段 tick 内是否跨越调号变更或未过期的乐句边界。 */
export function crossesWrittenBoundary(
  context: HarmonyRuleContext,
  from: number,
  to: number,
) {
  const { project, phraseBoundaries } = context.analysis;
  const initial = keyAtTick(project.keyEvents, from);
  return (
    project.keyEvents.some(
      (event) =>
        from < event.tick && event.tick <= to && !keyEquals(initial, event),
    ) ||
    phraseBoundaries.some(
      (boundary) =>
        !boundary.stale && from < boundary.tick && boundary.tick <= to,
    )
  );
}

export function crossesManualPhraseBoundary(
  context: Pick<HarmonyRuleContext, "analysis">,
  fromTick: number,
  toTick: number,
) {
  return context.analysis.phraseBoundaries.some(
    (boundary) =>
      boundary.source === "manual" &&
      fromTick < boundary.tick &&
      boundary.tick <= toTick,
  );
}
