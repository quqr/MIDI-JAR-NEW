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
import {
  defineStatefulRule,
  defineStatelessRule,
} from "@/domain/satb/harmony/rules/defineRule";
import {
  diagnostic,
  noteEvidence,
} from "@/domain/satb/harmony/rules/helpers/core";
import {
  RuleScheduler,
  runRulesSynchronously,
} from "@/domain/satb/harmony/runtime/engine";

/**
 * 运行时执行循环的会话级断言。
 * 来源：SATB-Master `runtime.ts` 的 `runRulesSynchronously` / `RuleScheduler` 契约，
 * 源 `pipeline.test.ts` 等谱面用例依赖尚未移植的 `.satbt` 编译器，这里用两个
 * 最小规则覆盖同一条链路：需求跳过 → 例外语境 → 严重度 → 归一化 → 仲裁 → 调度复用。
 */

const C_MAJOR: KeyReference = { tonic: { step: "C", alter: 0 }, mode: "major" };
const RULE_ID = "test.rule";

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

function session(withChords = true): SatbSession {
  const value = createEmptySession();
  value.lengthTicks = PPQ * 3;
  getVoiceTrack(value, "soprano")!.notes = [
    note("s1", 0, 74),
    note("s2", PPQ, 72),
    note("s3", PPQ * 2, 72),
  ];
  getVoiceTrack(value, "alto")!.notes = [
    note("a1", 0, 67),
    note("a2", PPQ, 64),
    note("a3", PPQ * 2, 64),
  ];
  getVoiceTrack(value, "tenor")!.notes = [
    note("t1", 0, 59),
    note("t2", PPQ, 60),
    note("t3", PPQ * 2, 60),
  ];
  getVoiceTrack(value, "bass")!.notes = [
    note("b1", 0, 43),
    note("b2", PPQ, 48),
    note("b3", PPQ * 2, 48),
  ];
  value.chordTrack.regions = withChords
    ? [
        chord("dominant", 0, 5),
        chord("tonic", PPQ, 1),
        chord("tonic-2", PPQ * 2, 1),
      ]
    : [];
  return value;
}

/** 在每个低音音符上产一条诊断；tick 由调用方决定落在哪一切片。 */
function bassRule(options: {
  id?: string;
  severity?: "error" | "warning" | "suggestion";
  downgradeSameHarmony?: boolean;
  tickIndex?: number;
  counter?: { calls: number };
}) {
  const id = options.id ?? RULE_ID;
  return defineStatelessRule({
    id,
    catalogNumber: "T.1",
    label: "测试规则",
    description: "测试用规则",
    rationale: "覆盖运行时链路",
    group: "voice",
    defaultSeverity: options.severity ?? "error",
    requires: ["complete-satb"],
    dependencyScope: "note",
    supportedExceptionContexts: options.downgradeSameHarmony
      ? ["same-harmony"]
      : [],
    defaultExceptionPolicies: options.downgradeSameHarmony
      ? { "same-harmony": "downgrade" }
      : {},
    evaluate(context) {
      if (options.counter) options.counter.calls += 1;
      const notes = context.notes({ voiceId: "bass" }).toArray();
      const target = notes[options.tickIndex ?? 0];
      if (!target) return [];
      return [
        diagnostic(
          id,
          target.note.startTick,
          target.note.startTick + target.note.durationTicks,
          ["bass"],
          [target.note],
          "测试诊断",
          "这是一条测试诊断。",
          { evidence: [noteEvidence(target.note)] },
        ),
      ];
    },
  });
}

describe("规则运行时", () => {
  it("缺少和弦轨时按 requires 产出结构化跳过", () => {
    const result = runRulesSynchronously([bassRule({})], session(false), {
      [RULE_ID]: "error",
    });

    expect(result.diagnostics).toEqual([]);
    // 无和弦轨且没有完整四声部切片：按 complete-satb 需求报上下文不足。
    expect(result.skippedRules).toMatchObject([
      { ruleId: RULE_ID, reason: "insufficient-context", partial: false },
    ]);
    expect(result.superseded).toBe(false);
  });

  it("正常执行时产出带稳定根因键的诊断", () => {
    const result = runRulesSynchronously([bassRule({})], session(), {
      [RULE_ID]: "error",
    });

    expect(result.diagnostics).toHaveLength(1);
    const [produced] = result.diagnostics;
    expect(produced.severity).toBe("error");
    expect(produced.noteIds).toEqual(["b1"]);
    expect(produced.voiceIds).toEqual(["bass"]);
    // 根因键 = 规则 + 范围 + 证据 + 消息键。
    expect(produced.id).toContain(`${RULE_ID}|note:b1|0-${PPQ}`);
    expect(produced.evidence.map((entry) => entry.value)).toEqual(["G2"]);
  });

  it("severity 为 off 时不执行规则也不产跳过", () => {
    const counter = { calls: 0 };
    const result = runRulesSynchronously([bassRule({ counter })], session(), {
      [RULE_ID]: "off",
    });

    expect(counter.calls).toBe(0);
    expect(result.diagnostics).toEqual([]);
    expect(result.skippedRules).toEqual([]);
  });

  it("同和声例外按声明降级而不丢弃诊断", () => {
    const result = runRulesSynchronously(
      [bassRule({ downgradeSameHarmony: true, tickIndex: 2 })],
      session(),
      { [RULE_ID]: "error" },
    );

    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].severity).toBe("warning");
  });

  it("有状态规则沿切片推进并在收尾时报告", () => {
    const stateful = defineStatefulRule({
      id: "test.stateful",
      catalogNumber: "T.2",
      label: "有状态测试规则",
      description: "沿着切片累积状态",
      rationale: "覆盖状态信封链路",
      group: "voice",
      defaultSeverity: "warning",
      requires: [],
      dependencyScope: "slice",
      process(context, incoming) {
        return {
          diagnostics: [],
          outgoing: [
            {
              id: `state-${context.sliceIndex}`,
              ownerRuleId: "test.stateful",
              createdAt: {
                tick: context.slice.tick,
                sliceIndex: context.sliceIndex,
              },
              payload: incoming.length + 1,
            },
          ],
        };
      },
      finalize(_context, remaining) {
        const last = remaining[remaining.length - 1];
        return {
          diagnostics: [
            diagnostic(
              "test.stateful",
              0,
              PPQ,
              ["bass"],
              [],
              "有状态诊断",
              `剩余 ${remaining.length} 个状态，计数 ${last?.payload}。`,
            ),
          ],
        };
      },
    });

    const result = runRulesSynchronously([stateful], session(), {
      "test.stateful": "warning",
    });

    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0].message).toContain("剩余 1 个状态");
  });

  it("非法状态信封被判为 rule-error 而不是静默丢弃", () => {
    const broken = defineStatefulRule({
      id: "test.broken",
      catalogNumber: "T.3",
      label: "越界状态规则",
      description: "写出越界信封",
      rationale: "覆盖状态校验",
      group: "voice",
      defaultSeverity: "warning",
      requires: [],
      dependencyScope: "slice",
      process(context) {
        return {
          diagnostics: [],
          outgoing: [
            {
              id: "bad",
              ownerRuleId: "test.broken",
              // 创建位置晚于当前切片，必须被拒绝。
              createdAt: {
                tick: context.slice.tick + PPQ * 10,
                sliceIndex: context.sliceIndex,
              },
              payload: 1,
            },
          ],
        };
      },
    });

    const result = runRulesSynchronously([broken], session(), {
      "test.broken": "warning",
    });

    expect(result.diagnostics).toEqual([]);
    expect(result.skippedRules).toMatchObject([
      { ruleId: "test.broken", reason: "rule-error" },
    ]);
  });

  it("调度器在输入与配置未变时复用规则结果", async () => {
    const counter = { calls: 0 };
    const scheduler = new RuleScheduler([bassRule({ counter })]);
    const request = {
      session: session(),
      severities: { [RULE_ID]: "error" as const },
      revision: 1,
    };

    const first = await scheduler.run(request);
    const second = await scheduler.run({ ...request, revision: 2 });
    expect(counter.calls).toBe(1);
    expect(second.diagnostics).toEqual(first.diagnostics);

    const third = await scheduler.run({
      ...request,
      revision: 3,
      configs: { [RULE_ID]: { threshold: 1 } },
    });
    expect(counter.calls).toBe(2);
    expect(third.diagnostics).toHaveLength(1);
  });

  it("取消后返回 superseded 且清空诊断", async () => {
    const scheduler = new RuleScheduler([bassRule({})]);
    const controller = new AbortController();
    controller.abort();

    const result = await scheduler.run({
      session: session(),
      severities: { [RULE_ID]: "error" },
      revision: 1,
      signal: controller.signal,
    });

    expect(result.superseded).toBe(true);
    expect(result.diagnostics).toEqual([]);
  });
});
