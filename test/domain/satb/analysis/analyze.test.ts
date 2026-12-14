import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import {
  createEmptySession,
  type SatbSession,
} from "@/domain/satb/model/session";
import type { NoteEvent } from "@/domain/satb/model/session";
import {
  analyzePhrases,
  inferPhrases,
  isCurrentPhraseBoundary,
  phraseAtTick,
} from "@/domain/satb/harmony/phrase";
import { phraseInputOf } from "@/domain/satb/harmony/phrase/input";

/**
 * 乐句分析的会话级断言。
 * 来源：SATB-Master `harmony/phrase/analyze.test.ts` 中只依赖
 * `createEmptyProject` + 音符时间网格的用例。
 * 依赖 `.satbt` 文本编译器（`compileScoreText`）与盲推和声（`inferHarmony`）的用例
 * 属于尚未移植的子系统，延后到对应里程碑；这里不含任何「改写断言凑绿」。
 */

function note(id: string, startTick: number, durationTicks: number): NoteEvent {
  return {
    id,
    startTick,
    durationTicks,
    pitch: { step: "C", alter: 0, octave: 4 },
    velocity: 80,
    locked: false,
    spellingSource: "manual",
  };
}

function setIntervals(
  session: SatbSession,
  intervals: readonly (readonly [number, number])[],
) {
  session.tracks.forEach((track) => {
    track.notes = intervals.map(([startTick, endTick], index) =>
      note(track.id + "-" + index, startTick, endTick - startTick),
    );
  });
}

function sessionOfMeasures(measures: number) {
  return createEmptySession({ measures });
}

describe("乐句分析", () => {
  it("将工程首尾作为确定边界并生成单个乐句", () => {
    const session = sessionOfMeasures(16);
    const result = analyzePhrases(phraseInputOf(session));

    expect(result.boundaries.map((boundary) => boundary.tick)).toEqual([
      0,
      PPQ * 4 * 16,
    ]);
    expect(result.segments).toMatchObject([
      {
        fromTick: 0,
        toTick: PPQ * 4 * 16,
        source: "inferred",
        confidence: "certain",
      },
    ]);
    expect(result.candidates).toEqual([]);
    expect(result.template.kind).toBe("single");
  });

  it("按人工边界生成相邻且不重叠的乐句", () => {
    const session = sessionOfMeasures(16);
    session.phraseBoundaries = [
      {
        id: "phrase-middle",
        tick: PPQ * 4,
        source: "manual",
        confidence: "certain",
      },
    ];

    const result = analyzePhrases(phraseInputOf(session));

    expect(
      result.segments.map((segment) => [segment.fromTick, segment.toTick]),
    ).toEqual([
      [0, PPQ * 4],
      [PPQ * 4, PPQ * 4 * 16],
    ]);
    expect(
      result.segments.every((segment) => segment.confidence === "certain"),
    ).toBe(true);
    expect(phraseAtTick(result.segments, PPQ * 4)).toMatchObject({
      fromTick: PPQ * 4,
    });
  });

  it("合并重复边界并优先保留人工边界", () => {
    const session = sessionOfMeasures(16);
    session.phraseBoundaries = [
      {
        id: "ambiguous",
        tick: PPQ,
        source: "inferred",
        confidence: "ambiguous",
      },
      { id: "certain", tick: PPQ, source: "manual", confidence: "certain" },
    ];

    const result = analyzePhrases(phraseInputOf(session));

    expect(
      result.boundaries.filter((boundary) => boundary.tick === PPQ),
    ).toEqual([expect.objectContaining({ id: "certain", source: "manual" })]);
  });

  it("按有效时长中点识别具有实际停顿的双乐句模板", () => {
    const session = sessionOfMeasures(2);
    session.lengthTicks = PPQ * 8;
    setIntervals(session, [
      [0, PPQ * 4],
      [PPQ * 5, PPQ * 8],
    ]);

    const input = phraseInputOf(session);
    const analyzed = analyzePhrases(input);
    const inferred = inferPhrases(input);
    const boundary = inferred.boundaries.find((item) => item.tick === PPQ * 4);

    expect(analyzed.template.kind).toBe("duple");
    expect(analyzed.candidates).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          tick: PPQ * 4,
          targetRatio: "half",
          support: "strong",
        }),
      ]),
    );
    expect(boundary).toMatchObject({
      source: "inferred",
      confidence: "probable",
      stale: false,
    });
    expect(isCurrentPhraseBoundary(input, boundary!)).toBe(true);
  });

  it("普通整齐重奏和强拍不会把连续材料切成多个乐句", () => {
    const session = sessionOfMeasures(3);
    session.lengthTicks = PPQ * 12;
    setIntervals(
      session,
      Array.from(
        { length: 12 },
        (_, index) => [index * PPQ, (index + 1) * PPQ] as const,
      ),
    );

    const result = inferPhrases(phraseInputOf(session));

    expect(result.template.kind).toBe("single");
    expect(result.boundaries.map((boundary) => boundary.tick)).toEqual([
      0,
      session.lengthTicks,
    ]);
  });

  it("长音在同一拍立即重奏时不建立强乐句边界", () => {
    const session = sessionOfMeasures(2);
    session.lengthTicks = PPQ * 8;
    setIntervals(session, [
      [0, PPQ * 4],
      [PPQ * 4, PPQ * 8],
    ]);

    const result = inferPhrases(phraseInputOf(session));

    expect(result.template.kind).toBe("single");
    expect(result.boundaries).toHaveLength(2);
  });

  it("同时支持两个规整断点时选择三乐句模板", () => {
    const session = sessionOfMeasures(6);
    session.lengthTicks = PPQ * 24;
    setIntervals(session, [
      [0, PPQ * 8],
      [PPQ * 9, PPQ * 16],
      [PPQ * 17, PPQ * 24],
    ]);

    const result = inferPhrases(phraseInputOf(session));

    expect(result.template.kind).toBe("triple");
    expect(
      result.boundaries
        .filter(
          (boundary) =>
            boundary.tick > 0 && boundary.tick < session.lengthTicks,
        )
        .map((boundary) => boundary.tick),
    ).toEqual([PPQ * 8, PPQ * 16]);
  });

  it("即使三个比例位置都有强断点，也最多生成两个内部边界", () => {
    const session = sessionOfMeasures(12);
    session.lengthTicks = PPQ * 48;
    setIntervals(session, [
      [0, PPQ * 16],
      [PPQ * 17, PPQ * 24],
      [PPQ * 25, PPQ * 32],
      [PPQ * 33, PPQ * 48],
    ]);

    const result = inferPhrases(phraseInputOf(session));
    const automatic = result.boundaries.filter(
      (boundary) => boundary.tick > 0 && boundary.tick < session.lengthTicks,
    );

    expect(automatic.length).toBeLessThanOrEqual(2);
    expect(result.segments.length).toBeLessThanOrEqual(3);
  });

  it("有效时长会排除结尾空白，不把音乐结束误作内部边界", () => {
    const session = sessionOfMeasures(2);
    session.lengthTicks = PPQ * 8;
    setIntervals(session, [[0, PPQ * 4]]);

    const result = inferPhrases(phraseInputOf(session));

    expect(result.template.kind).toBe("single");
    expect(result.boundaries).toHaveLength(2);
  });

  it("输入改变后不再将旧的自动边界用于实时分析", () => {
    const session = sessionOfMeasures(2);
    session.lengthTicks = PPQ * 8;
    setIntervals(session, [
      [0, PPQ * 4],
      [PPQ * 5, PPQ * 8],
    ]);
    session.phraseBoundaries = inferPhrases(
      phraseInputOf(session),
    ).boundaries.filter(
      (item) => item.tick > 0 && item.tick < session.lengthTicks,
    );
    session.tracks[0].notes[0].durationTicks += 1;

    const result = analyzePhrases(phraseInputOf(session), {
      generateCandidates: false,
    });

    expect(result.boundaries.map((boundary) => boundary.tick)).toEqual([
      0,
      session.lengthTicks,
    ]);
  });
});
