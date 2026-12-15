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
import { createHarmonyRuleContext } from "@/domain/satb/harmony/rules/context/createRuleContext";

/**
 * 规则上下文的会话级断言。
 * 来源：SATB-Master `harmony/rules/context/createRuleContext.test.ts` 与
 * `harmony/rules/services/services.test.ts`。
 *
 * 源用例用 `testing/fixtures/harmonyProject` 的 `correctionChord` 搭谱；
 * 目标侧没有那套修正工具（它属于修正面板的编辑链路），这里直接用会话模型
 * 构造同样的 V→I 三小节，覆盖查询、邻域、服务与诊断工厂的契约。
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

function note(id: string, startTick: number, midi: number): NoteEvent {
  return {
    id,
    startTick,
    durationTicks: PPQ,
    pitch: spellMidi(midi),
    velocity: 88,
    locked: false,
    spellingSource: "manual",
  };
}

/** 三小节：V → I → I，每声部都有连续三个起奏音。 */
function dominantTonicTonic(): SatbSession {
  const session = createEmptySession();
  session.lengthTicks = PPQ * 3;
  getVoiceTrack(session, "soprano")!.notes = [
    note("s1", 0, 74),
    note("s2", PPQ, 72),
    note("s3", PPQ * 2, 76),
  ];
  getVoiceTrack(session, "alto")!.notes = [
    note("a1", 0, 67),
    note("a2", PPQ, 64),
    note("a3", PPQ * 2, 67),
  ];
  getVoiceTrack(session, "tenor")!.notes = [
    note("t1", 0, 59),
    note("t2", PPQ, 60),
    note("t3", PPQ * 2, 64),
  ];
  getVoiceTrack(session, "bass")!.notes = [
    note("b1", 0, 43),
    note("b2", PPQ, 48),
    note("b3", PPQ * 2, 48),
  ];
  session.chordTrack.regions = [
    chord("dominant", 0, 5),
    chord("tonic", PPQ, 1),
    chord("tonic-2", PPQ * 2, 1),
  ];
  return session;
}

function contextOf(session = dominantTonicTonic(), revision = 1) {
  const analysis = buildHarmonyAnalysis(session, revision);
  return createHarmonyRuleContext(analysis);
}

describe("规则上下文", () => {
  it("按声部、起奏位置与角色查询音符", () => {
    const context = contextOf();

    expect(context.notes({ voiceId: "bass" }).count()).toBe(3);
    expect(
      context
        .notes({ voiceId: "bass" })
        .select(({ note }) => note.id)
        .toArray(),
    ).toEqual(["b1", "b2", "b3"]);
    // 每个声部在 PPQ 处都有一个起奏音。
    expect(context.notes({ startingAt: PPQ }).count()).toBe(4);
    expect(context.notes({ startingAfter: 0 }).count()).toBe(8);
    // 没有标注非和弦音角色时，角色查询为空。
    expect(context.notes({ role: "passing" }).count()).toBe(0);
  });

  it("按 tick 与重叠范围查询切片与区段", () => {
    const context = contextOf();

    expect(context.slices({ containingTick: 0 }).count()).toBe(1);
    expect(context.slices({ containingTick: 0 }).first()?.tick).toBe(0);
    expect(
      context.slices({ overlapping: { fromTick: 0, toTick: PPQ * 2 } }).count(),
    ).toBeGreaterThan(1);
    expect(context.sliceAt(PPQ * 2.5)?.chord?.id).toBe("tonic-2");

    const span = context.spans({ containingTick: 0 }).first();
    expect(span?.span.fromTick).toBe(0);
    expect(context.spanAt(0)?.span.id).toBe(span?.span.id);
    expect(context.spans({ id: span!.span.id }).count()).toBe(1);
    expect(context.spans().count()).toBeGreaterThanOrEqual(2);
  });

  it("沿同一路径导航音符与区段邻域", () => {
    const context = contextOf();
    const bass = context.notes({ voiceId: "bass" }).toArray();

    const first = context.noteNeighborhood(bass[0]);
    expect(first?.previous).toBeUndefined();
    expect(first?.next?.note.id).toBe("b2");
    expect(first?.attackSlice.tick).toBe(0);

    const middle = context.noteNeighborhood(bass[1]);
    expect(middle?.previous?.note.id).toBe("b1");
    expect(middle?.next?.note.id).toBe("b3");

    const span = context.spans().first()!;
    const neighborhood = context.spanNeighborhood(span);
    expect(neighborhood.previous).toBeUndefined();
    expect(neighborhood.next).toBeDefined();
    expect(neighborhood.outgoing).toBeDefined();
    // 跨 revision 复用视图必须被拒绝。
    expect(() =>
      contextOf(sessionWithFreshRevision(), 2).spanNeighborhood(span),
    ).toThrow();
  });

  it("按声部对、乐句、调号与终止式查询", () => {
    const context = contextOf();
    const transition = context.sliceTransitions().first();

    expect(context.voiceLeading.voicePairs(transition!).length).toBe(6);
    expect(context.sliceTransitions({ fromSliceIndex: 0 }).count()).toBe(1);
    expect(context.phrases().count()).toBeGreaterThan(0);
    expect(context.phraseAt(0)).toBeDefined();
    expect(context.phraseAt(PPQ * 2)?.toTick).toBe(PPQ * 3);
    // 工程起点由乐句分析补一个推断边界，人工切分处则没有边界。
    expect(context.boundaryAt(0)?.source).toBe("inferred");
    expect(context.boundaryAt(PPQ)).toBeUndefined();
    expect(context.keyAt(0)?.tonic.step).toBe("C");
    expect(context.melodyTransitions({ voiceId: "bass" }).count()).toBe(2);

    const cadence = context.cadences().first();
    expect(cadence?.kind).toBe("full");
    expect(cadence?.source).toBe("candidate");
    expect(cadence?.landingSpan?.span.fromTick).toBe(PPQ);
    expect(context.cadenceAt(0)?.id).toBe(cadence?.id);
  });

  it("services 保留书写音程、调内音级与和弦成员语义", () => {
    const context = contextOf();
    const bass = context.notes({ voiceId: "bass" }).toArray();
    const dominant = context.spans({ containingTick: 0 }).first()!.chords[0];

    const interval = context.pitch.writtenIntervalBetween(
      bass[0].note,
      bass[1].note,
    );
    expect(interval.diatonicSteps).toBe(3);
    expect(context.pitch.isStep(bass[0].note, bass[1].note)).toBe(false);
    expect(context.pitch.sameSoundingPitch(bass[1].note, bass[2].note)).toBe(
      true,
    );
    expect(context.pitch.sameWrittenPitch(bass[1].note, bass[2].note)).toBe(
      true,
    );
    expect(context.pitch.scaleDegreeOf(bass[1].note, context.keyAt(PPQ)!)).toBe(
      1,
    );

    expect(context.harmony.isWrittenChordTone(bass[0].note, dominant)).toBe(
      true,
    );
    expect(
      context.harmony.chordMembersAt(context.sliceAt(0)!).length,
    ).toBeGreaterThanOrEqual(3);
    expect(context.harmony.primaryInterpretation(dominant)).toMatchObject({
      status: "resolved",
    });

    expect(context.metric.positionAt(0)).toBeDefined();
    // 区间默认左开右开，PPQ 处的拍点才落在 (0, 2·PPQ) 内。
    expect(context.metric.positionsBetween(0, PPQ * 2).length).toBeGreaterThan(
      0,
    );
  });

  it("诊断工厂补全主体引用、证据与范围", () => {
    const context = contextOf();
    const bass = context.notes({ voiceId: "bass" }).toArray().slice(0, 2);

    const produced = context.diagnostics.forNotes({
      ruleId: "test-rule",
      notes: bass,
      title: "测试",
      message: "测试诊断",
    });
    expect(produced.tick).toBe(0);
    expect(produced.endTick).toBe(PPQ * 2);
    expect(produced.voiceIds).toEqual(["bass"]);
    expect(produced.noteIds).toEqual(["b1", "b2"]);
    expect(produced.evidence).toHaveLength(2);
    expect(produced.subjects?.origin?.noteIds).toEqual(["b1", "b2"]);

    const span = context.spans().first()!;
    const spanDiagnostic = context.diagnostics.forSpan({
      ruleId: "test-rule",
      span,
      title: "测试",
      message: "测试区段诊断",
    });
    expect(spanDiagnostic.chordIds).toEqual(["dominant"]);
    expect(spanDiagnostic.subjects?.origin?.spanIds).toEqual([span.span.id]);

    // 空消息、越界范围与过期视图都不允许静默通过。
    expect(() =>
      context.diagnostics.forNotes({
        ruleId: "test-rule",
        notes: bass,
        title: " ",
        message: "测试",
      }),
    ).toThrow();
    expect(() =>
      context.diagnostics.forNotes({
        ruleId: "test-rule",
        notes: bass,
        title: "测试",
        message: "测试",
        endTick: PPQ * 10,
      }),
    ).toThrow();
    expect(() =>
      contextOf(sessionWithFreshRevision(), 2).diagnostics.forNotes({
        ruleId: "test-rule",
        notes: bass,
        title: "测试",
        message: "测试",
      }),
    ).toThrow();
  });

  it("上下文与分析快照一起冻结", () => {
    const context = contextOf();

    expect(Object.isFrozen(context)).toBe(true);
    expect(Object.isFrozen(context.analysis)).toBe(true);
    expect(() => {
      (context as { analysis: unknown }).analysis = undefined;
    }).toThrow();
  });
});

function sessionWithFreshRevision() {
  return dominantTonicTonic();
}
