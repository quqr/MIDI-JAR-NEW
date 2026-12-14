import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { buildMetricTimeline } from "@/domain/satb/model/metric";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  type NoteEvent,
} from "@/domain/satb/model/session";
import { phraseInputOf } from "@/domain/satb/harmony/phrase/input";
import {
  hasMinimumEventPhraseLength,
  measurePosition,
  phraseTemplate,
  selectEventDivisions,
  shortOpeningMeasure,
} from "@/domain/satb/harmony/phrase/segmentation";
import {
  isCurrentPhraseBoundary,
  phraseInferenceFingerprint,
} from "@/domain/satb/harmony/phrase/fingerprint";
import type { PhraseBoundaryCandidate } from "@/domain/satb/harmony/phrase/types";

const MEASURE = PPQ * 4;

function note(
  id: string,
  startTick: number,
  midi: number,
  duration = PPQ,
): NoteEvent {
  return {
    id,
    startTick,
    durationTicks: duration,
    pitch: spellMidi(midi),
    velocity: 90,
    locked: false,
    spellingSource: "manual",
  };
}

function candidate(tick: number, score = 2): PhraseBoundaryCandidate {
  return {
    tick,
    targetRatio: "half",
    distanceToTarget: 0,
    support: "strong",
    score,
    confidence: "probable",
    evidence: [],
  };
}

function sessionOfMeasures(measures: number) {
  const session = createEmptySession();
  session.lengthTicks = measures * MEASURE;
  getVoiceTrack(session, "soprano")!.notes = [
    note("s1", 0, 72, MEASURE),
    note("s2", MEASURE, 74, MEASURE),
  ];
  return session;
}

describe("乐句输入适配", () => {
  it("把会话摊平成结构型输入，轨道 id 用声部名", () => {
    const session = sessionOfMeasures(4);
    const input = phraseInputOf(session);

    expect(input.lengthTicks).toBe(session.lengthTicks);
    expect(input.ppq).toBe(PPQ);
    expect(input.satbTracks?.map((track) => track.id)).toEqual([
      "soprano",
      "alto",
      "tenor",
      "bass",
    ]);
    expect(input.structure?.phraseBoundaries).toBe(session.phraseBoundaries);
    expect(input.chordTrack?.cadenceAnnotations).toEqual([]);
  });
});

describe("乐句长度网格", () => {
  it("measurePosition 以小节号 + 小数表示位置", () => {
    const timeline = buildMetricTimeline(sessionOfMeasures(4));
    expect(measurePosition(timeline, 0)).toBe(1);
    expect(measurePosition(timeline, MEASURE)).toBe(2);
    expect(measurePosition(timeline, MEASURE + PPQ * 2)).toBe(2.5);
  });

  it("弱起小节按后续小节倒推位置", () => {
    const session = sessionOfMeasures(4);
    session.meterEvents = [
      { id: "m1", tick: 0, numerator: 1, denominator: 4 },
      { id: "m2", tick: PPQ, numerator: 4, denominator: 4 },
    ];
    const timeline = buildMetricTimeline(session);
    expect(shortOpeningMeasure(timeline)?.startTick).toBe(0);
    // 弱起只占 1 拍：起点按「第 1 小节内 0.25 处」折算，正拍落在 2
    expect(measurePosition(timeline, 0)).toBe(1.75);
    expect(measurePosition(timeline, PPQ)).toBe(2);
  });

  it("下限是两小节：正好两小节通过，差一拍不通过", () => {
    const timeline = buildMetricTimeline(sessionOfMeasures(4));
    expect(hasMinimumEventPhraseLength(timeline, 0, MEASURE * 2)).toBe(true);
    expect(hasMinimumEventPhraseLength(timeline, 0, MEASURE * 2 - PPQ)).toBe(
      false,
    );
    expect(hasMinimumEventPhraseLength(timeline, 0, MEASURE * 3)).toBe(true);
  });
});

describe("结构模板选择", () => {
  it("按候选个数给出 single / duple / triple / multi", () => {
    expect(phraseTemplate([]).kind).toBe("single");
    expect(phraseTemplate([candidate(MEASURE)]).kind).toBe("duple");
    expect(
      phraseTemplate([candidate(MEASURE), candidate(MEASURE * 2)]).kind,
    ).toBe("triple");
    expect(
      phraseTemplate([
        candidate(MEASURE),
        candidate(MEASURE * 2),
        candidate(MEASURE * 3),
      ]).kind,
    ).toBe("multi");
  });

  it("中点候选能提高长度评分时切开，低分候选则整段保留", () => {
    const timeline = buildMetricTimeline(sessionOfMeasures(8));
    const range = { startTick: 0, endTick: MEASURE * 8 };

    // 8 小节整段评分 -1；切成 4+4 各得 +1，加上候选自身分数才有净增益
    const split = selectEventDivisions(
      timeline,
      range,
      [0, MEASURE * 8],
      [candidate(MEASURE * 4, 5)],
    );
    expect(split.kind).toBe("duple");
    if (split.kind === "duple")
      expect(split.boundaries[0].tick).toBe(MEASURE * 4);

    const weak = selectEventDivisions(
      timeline,
      range,
      [0, MEASURE * 8],
      [candidate(MEASURE * 4, -5)],
    );
    expect(weak.kind).toBe("single");

    const keep = selectEventDivisions(timeline, range, [0, MEASURE * 8], []);
    expect(keep.kind).toBe("single");
  });

  it("固定边界把候选限制在各自区间内", () => {
    const timeline = buildMetricTimeline(sessionOfMeasures(12));
    const range = { startTick: 0, endTick: MEASURE * 12 };
    const template = selectEventDivisions(
      timeline,
      range,
      [0, MEASURE * 6, MEASURE * 12],
      // 落在固定边界上的候选不参与，区间内的候选各自生效
      [
        candidate(MEASURE * 6, 5),
        candidate(MEASURE * 3, 5),
        candidate(MEASURE * 9, 5),
      ],
    );
    // 两个边界 = 三段 = triple；落在固定边界上的候选被剔除
    expect(template.kind).toBe("triple");
    if (template.kind === "triple")
      expect(template.boundaries.map((boundary) => boundary.tick)).toEqual([
        MEASURE * 3,
        MEASURE * 9,
      ]);
  });
});

describe("乐句推导指纹", () => {
  it("同一份输入指纹稳定，音符变化会改变指纹", () => {
    const session = sessionOfMeasures(4);
    const input = phraseInputOf(session);
    const baseline = phraseInferenceFingerprint(input);
    expect(phraseInferenceFingerprint(phraseInputOf(session))).toBe(baseline);

    getVoiceTrack(session, "alto")!.notes = [note("a1", 0, 65)];
    expect(phraseInferenceFingerprint(phraseInputOf(session))).not.toBe(
      baseline,
    );
  });

  it("人工边界永远视为当前有效，过期自动边界失效", () => {
    const input = phraseInputOf(sessionOfMeasures(4));
    const manual = {
      id: "b1",
      tick: MEASURE,
      source: "manual" as const,
      confidence: "certain" as const,
    };
    expect(isCurrentPhraseBoundary(input, manual)).toBe(true);

    const inferred = {
      ...manual,
      source: "inferred" as const,
      inferenceFingerprint: phraseInferenceFingerprint(input),
    };
    expect(isCurrentPhraseBoundary(input, inferred)).toBe(true);
    expect(isCurrentPhraseBoundary(input, { ...inferred, stale: true })).toBe(
      false,
    );
    expect(
      isCurrentPhraseBoundary(input, {
        ...inferred,
        inferenceFingerprint: "outdated",
      }),
    ).toBe(false);
  });
});
