import type {
  PhraseConfidence,
  PhraseSupport,
  PhraseTargetRatio,
} from "./types";

/**
 * 乐句推导的策略常量与比较秩。
 * 来源：SATB-Master `harmony/phrase/analyze.ts` 头部常量（原实现与其混在
 * 同一个 1113 行文件里，移植时按职责拆开，数值一个不改）。
 */
export const REGULAR_PHRASE_POLICY = Object.freeze({
  maxAutomaticPhrases: 3,
  searchWindowRatio: 0.08,
  minimumAutomaticPhraseMeasures: 1,
  shortPhraseStrongBreakMeasures: 2,
});

export const coordinatedVoices = 2;
export const strongMetricLevel = 2;
export const longReleaseBeats = 2;

export const confidenceRank: Record<PhraseConfidence, number> = {
  ambiguous: 0,
  probable: 1,
  certain: 2,
};

export const supportRank: Record<PhraseSupport, number> = {
  weak: 0,
  moderate: 1,
  strong: 2,
};

export type RegularTargetRatio = Exclude<PhraseTargetRatio, "event">;

export const targetRatioValue: Record<RegularTargetRatio, number> = {
  half: 0.5,
  third: 1 / 3,
  "two-thirds": 2 / 3,
};
