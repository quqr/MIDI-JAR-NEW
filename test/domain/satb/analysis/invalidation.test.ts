import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import {
  createEmptySession,
  type SatbSession,
} from "@/domain/satb/model/session";
import { computeAnalysisInvalidationRanges } from "@/domain/satb/harmony/analysis/invalidation";
import type { ProjectSnapshot } from "@/domain/satb/harmony/analysis/types";

/**
 * 增量失效范围。
 * 来源：SATB-Master `harmony/analysis.ts` 的 `computeAnalysisInvalidationRanges`。
 */

function snapshot(session: SatbSession): ProjectSnapshot {
  return structuredClone(session) as ProjectSnapshot;
}

function sessionWithNotes() {
  const session = createEmptySession({ measures: 4 });
  const soprano = session.tracks.find(
    (track) => track.kind === "voice" && track.voice === "soprano",
  )!;
  soprano.notes = [
    {
      id: "s1",
      startTick: 0,
      durationTicks: PPQ,
      pitch: { step: "C", alter: 0, octave: 5 },
      velocity: 80,
      locked: false,
      spellingSource: "manual",
    },
    {
      id: "s2",
      startTick: PPQ * 2,
      durationTicks: PPQ,
      pitch: { step: "E", alter: 0, octave: 5 },
      velocity: 80,
      locked: false,
      spellingSource: "manual",
    },
  ];
  return session;
}

describe("增量失效范围", () => {
  it("没有上一版快照时整曲失效，并覆盖全部粒度", () => {
    const current = snapshot(createEmptySession({ measures: 4 }));
    const ranges = computeAnalysisInvalidationRanges(undefined, current);

    expect(ranges).toHaveLength(1);
    expect(ranges[0]).toMatchObject({
      fromTick: 0,
      toTick: current.lengthTicks,
      scopes: ["note", "slice", "chord", "phrase", "project"],
    });
  });

  it("完全相同的快照产生空数组", () => {
    const before = snapshot(sessionWithNotes());
    expect(computeAnalysisInvalidationRanges(before, before)).toEqual([]);
  });

  it("音符改动只影响该声部的相邻上下文", () => {
    const before = snapshot(sessionWithNotes());
    const after = structuredClone(before) as SatbSession;
    const soprano = after.tracks.find(
      (track) => track.kind === "voice" && track.voice === "soprano",
    )!;
    soprano.notes[1] = {
      ...soprano.notes[1],
      pitch: { step: "F", alter: 0, octave: 5 },
    };

    const ranges = computeAnalysisInvalidationRanges(before, snapshot(after));

    expect(ranges).toHaveLength(1);
    // 同声部前一个音从 0 起，失效范围向前扩到它；向后覆盖改动音的结束
    expect(ranges[0]).toMatchObject({
      fromTick: 0,
      scopes: ["note", "slice", "phrase"],
    });
    expect(ranges[0].toTick).toBeGreaterThanOrEqual(PPQ * 3);
  });

  it("调号变化让整曲的切片/和弦/乐句/工程层失效", () => {
    const before = snapshot(sessionWithNotes());
    const after = structuredClone(before) as SatbSession;
    after.keyEvents[0] = {
      ...after.keyEvents[0],
      tonic: { step: "G", alter: 0 },
    };

    const ranges = computeAnalysisInvalidationRanges(before, snapshot(after));

    expect(ranges).toContainEqual(
      expect.objectContaining({
        fromTick: 0,
        toTick: after.lengthTicks,
        scopes: ["slice", "chord", "phrase", "project"],
      }),
    );
  });

  it("拍号变化只让乐句与工程层失效", () => {
    const before = snapshot(sessionWithNotes());
    const after = structuredClone(before) as SatbSession;
    after.meterEvents[0] = { ...after.meterEvents[0], numerator: 3 };

    const ranges = computeAnalysisInvalidationRanges(before, snapshot(after));

    expect(ranges).toEqual([
      { fromTick: 0, toTick: after.lengthTicks, scopes: ["phrase", "project"] },
    ]);
  });

  it("相邻区间会合并作用域", () => {
    const before = snapshot(sessionWithNotes());
    const after = structuredClone(before) as SatbSession;
    const soprano = after.tracks.find(
      (track) => track.kind === "voice" && track.voice === "soprano",
    )!;
    soprano.notes[0] = {
      ...soprano.notes[0],
      pitch: { step: "D", alter: 0, octave: 5 },
    };
    after.phraseBoundaries = [
      { id: "p1", tick: PPQ * 2, source: "manual", confidence: "certain" },
    ];

    const ranges = computeAnalysisInvalidationRanges(before, snapshot(after));

    // 音符改动 + 乐句边界改动都覆盖 0 起点，合并成一条
    expect(ranges).toHaveLength(1);
    expect(ranges[0].fromTick).toBe(0);
    expect(ranges[0].scopes).toContain("note");
    expect(ranges[0].scopes).toContain("phrase");
  });
});
