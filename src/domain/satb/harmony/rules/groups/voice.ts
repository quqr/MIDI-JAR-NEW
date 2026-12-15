import type { RuleDiagnostic } from "../definitions";
import type { RuleConfig } from "../types";
import type { AnalysisNote } from "../../analysis/types";
import {
  DEFAULT_VOICE_RANGES,
  VOICE_DEFAULT_NAMES,
  VOICE_ORDER,
  type VoiceId,
} from "../../../model/ids";
import { formatSpelledPitch, toMidi } from "../../../model/pitch";
import {
  chordEvidence,
  chordLabel,
  diagnostic,
  noteEvidence,
  voiceName,
} from "../helpers/core";
import type { HarmonyRuleContext } from "../context/createRuleContext";
import { defineRuleGroup, defineStatelessRule } from "../defineRule";

/**
 * A 组：声部与织体（A.1–A.5）。
 * 来源：SATB-Master `rules/groups/voice.ts`（A.1–A.4）与
 * `rules/groups/basicTeaching.ts` 的 A.5。
 *
 * 与源的差别：
 * - 音域默认值取会话的 `DEFAULT_VOICE_RANGES`（源为 `VOICE_CONFIG`），数值一致；
 * - A.5 的严格四部开关读 `session.voiceSettings.strictFourPartTexture`
 *   （源读 `project.ruleProfile.shared.strictFourPartTexture`，目标把 profile
 *   放在独立 store 里，会话只保留开关本身）。
 */

function configuredVoiceRange(config: RuleConfig, voiceId: VoiceId) {
  const fallback = DEFAULT_VOICE_RANGES[voiceId];
  const configured = config[voiceId];
  const minimum =
    configured && typeof configured === "object" && "minMidi" in configured
      ? configured.minMidi
      : fallback.minMidi;
  const maximum =
    configured && typeof configured === "object" && "maxMidi" in configured
      ? configured.maxMidi
      : fallback.maxMidi;
  return { minimum, maximum };
}

export function voiceRangeRule(
  context: HarmonyRuleContext,
  config: RuleConfig,
) {
  return context
    .notes()
    .select((candidate) => ({
      candidate,
      midi: toMidi(candidate.note.pitch),
      ...configuredVoiceRange(config, candidate.voiceId),
    }))
    .where(({ midi, minimum, maximum }) => midi < minimum || midi > maximum)
    .select(({ candidate, midi, minimum, maximum }) =>
      context.diagnostics.forNotes({
        ruleId: "voice.range",
        notes: [candidate],
        title: "超出建议音域",
        message: `${voiceName(context.analysis, candidate.voiceId)}建议使用 MIDI ${minimum}-${maximum}，当前音高为 ${formatSpelledPitch(candidate.note.pitch)}（MIDI ${midi}）。`,
        params: { midi, minimum, maximum },
      }),
    )
    .toArray();
}

export function noteOverlapRule(context: HarmonyRuleContext) {
  const diagnostics: RuleDiagnostic[] = [];
  VOICE_ORDER.forEach((voiceId) => {
    // 保持「仍在发声」的音符列表：按起音顺序扫描，先淘汰已经结束的。
    const active: AnalysisNote[] = [];
    for (const { note: current } of context.notes({ voiceId })) {
      for (let index = active.length - 1; index >= 0; index -= 1) {
        const previous = active[index];
        if (previous.startTick + previous.durationTicks <= current.startTick)
          active.splice(index, 1);
      }
      active.forEach((previous) => {
        diagnostics.push(
          diagnostic(
            "voice.polyphonic-overlap",
            current.startTick,
            Math.min(
              previous.startTick + previous.durationTicks,
              current.startTick + current.durationTicks,
            ),
            [voiceId],
            [previous, current],
            "同声部音符重叠",
            `${voiceName(context.analysis, voiceId)}中存在时间上互相重叠的音符。`,
            {
              evidence: [
                noteEvidence(previous, "先开始的音"),
                noteEvidence(current, "后开始的音"),
              ],
            },
          ),
        );
      });
      active.push(current);
    }
  });
  return diagnostics;
}

interface AdjacentVoicePairFact {
  upperId: VoiceId;
  lowerId: VoiceId;
  upper: NonNullable<
    HarmonyRuleContext["analysis"]["slices"][number]["notes"][VoiceId]
  >;
  lower: NonNullable<
    HarmonyRuleContext["analysis"]["slices"][number]["notes"][VoiceId]
  >;
  tick: number;
  endTick: number;
  distance: number;
}

function adjacentVoicePairFacts(context: HarmonyRuleContext) {
  const facts: AdjacentVoicePairFact[] = [];
  const adjacent: [VoiceId, VoiceId][] = [
    ["soprano", "alto"],
    ["alto", "tenor"],
    ["tenor", "bass"],
  ];
  for (const slice of context.slices()) {
    adjacent.forEach(([upperId, lowerId]) => {
      const upper = slice.notes[upperId];
      const lower = slice.notes[lowerId];
      if (!upper || !lower) return;
      facts.push({
        upperId,
        lowerId,
        upper,
        lower,
        tick: slice.tick,
        endTick: slice.endTick,
        distance: toMidi(upper.pitch) - toMidi(lower.pitch),
      });
    });
  }
  return facts;
}

function verticalDiagnostic(
  analysis: HarmonyRuleContext["analysis"],
  fact: AdjacentVoicePairFact,
  ruleId: "voice.crossing" | "voice.upper-spacing",
  title: string,
  message: string,
) {
  return diagnostic(
    ruleId,
    fact.tick,
    fact.endTick,
    [fact.upperId, fact.lowerId],
    [fact.upper, fact.lower],
    title,
    message,
    {
      params: { semitones: Math.abs(fact.distance) },
      evidence: [
        noteEvidence(fact.upper, voiceName(analysis, fact.upperId)),
        noteEvidence(fact.lower, voiceName(analysis, fact.lowerId)),
        {
          kind: "interval",
          label: "垂直间距",
          value: `${Math.abs(fact.distance)} 个半音`,
        },
      ],
    },
  );
}

export function voiceCrossingRule(context: HarmonyRuleContext) {
  const { analysis } = context;
  const diagnostics: RuleDiagnostic[] = [];
  adjacentVoicePairFacts(context).forEach((fact) => {
    if (fact.distance >= 0) return;
    diagnostics.push(
      verticalDiagnostic(
        analysis,
        fact,
        "voice.crossing",
        "声部交叉",
        "较高声部低于相邻的较低声部。",
      ),
    );
  });
  return diagnostics;
}

export function upperVoiceSpacingRule(context: HarmonyRuleContext) {
  const { analysis } = context;
  const diagnostics: RuleDiagnostic[] = [];
  adjacentVoicePairFacts(context).forEach((fact) => {
    if (fact.lowerId === "bass" || fact.distance <= 12) return;
    diagnostics.push(
      verticalDiagnostic(
        analysis,
        fact,
        "voice.upper-spacing",
        "上三声部间距过宽",
        "S-A 与 A-T 的相邻声部间距通常不应超过八度。",
      ),
    );
  });
  return diagnostics;
}

export function incompleteSatbRule(context: HarmonyRuleContext) {
  const { analysis } = context;
  const diagnostics: RuleDiagnostic[] = [];
  if (!analysis.project.voiceSettings.strictFourPartTexture) return diagnostics;

  for (const slice of context.slices()) {
    if (!slice.chord || slice.completeSatb) continue;
    const missing = VOICE_ORDER.filter((voiceId) => !slice.notes[voiceId]);
    diagnostics.push(
      diagnostic(
        "voice.incomplete-satb",
        slice.tick,
        slice.endTick,
        [],
        [],
        "四声部配置不完整",
        `${chordLabel(slice.chord)} 所在位置缺少 ${missing.join("、")} 声部。严格四部织体要求和弦区间内 SATB 同时存在。`,
        {
          chordIds: [slice.chord.id],
          params: { missingVoices: missing.join(",") },
          evidence: [chordEvidence(slice.chord)],
        },
      ),
    );
  }
  return diagnostics;
}

export const VOICE_RULES = defineRuleGroup(
  defineStatelessRule({
    id: "voice.range",
    catalogNumber: "A.1",
    label: "超出建议音域",
    description: "检查 SATB 各声部音符是否落在人声合唱的常规建议音域之内。",
    rationale:
      "四部合唱作业按各声部的建议音域检查演唱可行性，上下界均包含在范围内。教材分析沿用相同音域，将越界音标为建议，供读谱时核对。",
    group: "voice",
    defaultSeverity: "warning",
    requires: ["written-pitches"],
    dependencyScope: "note",
    options: VOICE_ORDER.map((voiceId) => ({
      kind: "pitch-range" as const,
      key: voiceId,
      label: `${VOICE_DEFAULT_NAMES[voiceId]}域`,
      description: `${VOICE_DEFAULT_NAMES[voiceId]}声部的建议音域上下界。`,
      section: "threshold" as const,
      required: true,
      defaultValue: { ...DEFAULT_VOICE_RANGES[voiceId] },
    })),
    evaluate: voiceRangeRule,
  }),
  defineStatelessRule({
    id: "voice.polyphonic-overlap",
    catalogNumber: "A.2",
    label: "同声部音符重叠",
    description: "检查同一单音声部内是否存在时间重叠的多个音符。",
    rationale:
      "在标准四部和声写作中，SATB 各声部均为严格的单旋律线条，同一声部在同一时刻只能发出一处音高。同声部出现发音重叠破坏了单声部线条的独立性与歌唱逻辑。",
    group: "voice",
    defaultSeverity: "error",
    requires: ["written-pitches"],
    dependencyScope: "note",
    evaluate: noteOverlapRule,
  }),
  defineStatelessRule({
    id: "voice.crossing",
    catalogNumber: "A.3",
    label: "声部交叉",
    description: "检查较高声部的音高是否低于相邻的较低声部。",
    rationale:
      "古典和声要求各声部在纵向上保持清晰的音高层级（S > A > T > B）。声部交叉会使各声部的音色、旋律线条和功能听觉产生混淆，破坏四部合唱织体原本清晰通透的层次感。",
    group: "voice",
    defaultSeverity: "error",
    requires: ["written-pitches"],
    dependencyScope: "slice",
    evaluate: voiceCrossingRule,
  }),
  defineStatelessRule({
    id: "voice.upper-spacing",
    catalogNumber: "A.4",
    label: "上三声部间距过宽",
    description: "检查相邻上三声部（S-A、A-T）之间的纵向音程是否超过八度。",
    rationale:
      "传统四部和声采用密集排列法或开放排列法，S-A 与 A-T 之间的距离均不得超过纯八度，否则会在纵向上产生声部空洞；男高音与男低音之间因低音声部的支撑作用则允许超过八度。",
    group: "voice",
    defaultSeverity: "warning",
    requires: ["written-pitches"],
    dependencyScope: "slice",
    evaluate: upperVoiceSpacingRule,
  }),
  defineStatelessRule({
    id: "voice.incomplete-satb",
    catalogNumber: "A.5",
    label: "四声部不完整",
    description: "检查在严格四部和声写作中各声部是否均有有效发音。",
    rationale:
      "严格四部和声练习要求 SATB 四个声部自始至终保持连续发声与织体丰满，无特殊声部减缩或休息设计时不应出现声部缺位。",
    group: "voice",
    defaultSeverity: "suggestion",
    requires: ["written-pitches"],
    dependencyScope: "slice",
    evaluate: incompleteSatbRule,
  }),
);
