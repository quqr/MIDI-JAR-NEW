import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import {
  resolveChordIdentity,
  semanticsFromChordDraft,
  type ChordDraft,
  type KeyReference,
} from "@/domain/satb/model/chord";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  type ChordRegion,
  type NoteEvent,
  type SatbSession,
} from "@/domain/satb/model/session";
import { buildHarmonyAnalysis } from "@/domain/satb/harmony/analysis";

/**
 * 和声分析快照的会话级断言。
 * 来源：SATB-Master `harmony/analysis.ts` 的 `buildHarmonyAnalysis` 契约；
 * 源 `runtime.test.ts` / `segments.test.ts` 里的谱面用例依赖尚未移植的
 * `.satbt` 文本编译器，这里只覆盖与快照装配相关的结构性事实。
 */

const C_MAJOR: KeyReference = { tonic: { step: "C", alter: 0 }, mode: "major" };

function chord(id: string, startTick: number, degree: 1 | 5): ChordRegion {
  const draft: ChordDraft = {
    degree,
    degreeAlteration: 0,
    quality: "major",
    inversion: 0,
    localKey: C_MAJOR,
    source: "manual",
    confidence: "certain",
  };
  return {
    id,
    startTick,
    durationTicks: PPQ,
    identity: resolveChordIdentity(draft, C_MAJOR),
    semantics: semanticsFromChordDraft(draft),
    locked: false,
  };
}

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
    velocity: 88,
    locked: false,
    spellingSource: "manual",
  };
}

function dominantToTonic(): SatbSession {
  const session = createEmptySession();
  session.lengthTicks = PPQ * 2;
  getVoiceTrack(session, "soprano")!.notes = [
    note("s-v", 0, 74),
    note("s-i", PPQ, 72),
  ];
  getVoiceTrack(session, "alto")!.notes = [
    note("a-v", 0, 67),
    note("a-i", PPQ, 67),
  ];
  getVoiceTrack(session, "tenor")!.notes = [
    note("t-v", 0, 59),
    note("t-i", PPQ, 64),
  ];
  getVoiceTrack(session, "bass")!.notes = [
    note("b-v", 0, 43),
    note("b-i", PPQ, 36),
  ];
  session.chordTrack.regions = [
    chord("dominant", 0, 5),
    chord("tonic", PPQ, 1),
  ];
  return session;
}

describe("和声分析快照", () => {
  it("装配切片、区段、转换、连接与上下文索引", () => {
    const analysis = buildHarmonyAnalysis(dominantToTonic(), 7);

    expect(analysis.revision).toBe(7);
    expect(analysis.slices.map((slice) => [slice.tick, slice.endTick])).toEqual(
      [
        [0, PPQ],
        [PPQ, PPQ * 2],
      ],
    );
    expect(analysis.harmonySpans).toHaveLength(2);
    expect(analysis.sliceTransitions).toHaveLength(1);
    expect(analysis.melodyTransitions).toHaveLength(4);
    expect(analysis.connections).toMatchObject([
      {
        relation: "dominant-to-tonic",
        contiguous: true,
        sameKey: true,
        targetMatched: undefined,
      },
    ]);
    expect(analysis.cadenceCandidates).toMatchObject([
      { kind: "full", form: "authentic", completion: "perfect" },
    ]);
    expect(analysis.contextFacts.bassStepUpTransitionIds).toEqual([]);
    // 外声部都变了，所以这次转换不属于「只有内声部移动」。
    expect(analysis.contextFacts.innerVoiceTransitionIds).toEqual([]);
    expect(analysis.contextFacts.sameHarmonyTransitionIds).toEqual([]);
    // 只有一个候选（从 V 起算），没有已确认标注，因此按落点索引只有一项。
    expect([...analysis.cadenceAtTick.keys()]).toEqual([0]);
    expect(analysis.noteById.size).toBe(8);
    expect(analysis.noteVoiceById.get("b-i")).toBe("bass");
    expect(analysis.auxiliarySummary).toEqual({ trackCount: 0, noteCount: 0 });
  });

  it("快照是不可变的克隆，与调用方会话脱钩", () => {
    const session = dominantToTonic();
    const analysis = buildHarmonyAnalysis(session);

    expect(Object.isFrozen(analysis)).toBe(true);
    expect(Object.isFrozen(analysis.slices)).toBe(true);
    expect(analysis.project).not.toBe(session);

    getVoiceTrack(session, "bass")!.notes[1] = note("b-i2", PPQ, 38);
    expect(analysis.notesByVoice.bass[1].pitch.octave).toBe(2);
  });

  it("对比上一次快照时给出增量失效范围", () => {
    const session = dominantToTonic();
    const first = buildHarmonyAnalysis(session);
    expect(first.invalidationRanges).toHaveLength(1);
    expect(first.invalidationRanges[0].scopes).toEqual([
      "note",
      "slice",
      "chord",
      "phrase",
      "project",
    ]);

    const edited = dominantToTonic();
    getVoiceTrack(edited, "alto")!.notes[1] = note("a-i2", PPQ, 65);
    const second = buildHarmonyAnalysis(edited, 1, first.project);

    expect(second.invalidationRanges.length).toBeGreaterThan(0);
    expect(second.invalidationRanges[0].scopes).toContain("note");
  });
});
