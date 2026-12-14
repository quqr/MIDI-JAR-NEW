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
import { createDefaultRuleProfile } from "@/domain/satb/model/ruleProfile";
import { runHarmonyRules } from "@/domain/satb/harmony/runtime/run";

/**
 * A 组（声部与织体）规则的行为断言，走 UI 同款入口 `runHarmonyRules`。
 * 来源：SATB-Master `groups/__tests__/voice.test.ts` 的音域配置用例 +
 * `voice` 组其余规则的语义；源用例依赖 `.satbt` 编译器与 `checkHarmony`，
 * 这里用会话模型直接构造同样的谱面。
 */

const C_MAJOR: KeyReference = { tonic: { step: "C", alter: 0 }, mode: "major" };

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

function sessionWith(
  lines: Partial<Record<"soprano" | "alto" | "tenor" | "bass", NoteEvent[]>>,
) {
  const session = createEmptySession();
  session.lengthTicks = PPQ;
  for (const [voiceId, notes] of Object.entries(lines)) {
    getVoiceTrack(session, voiceId as "soprano")!.notes = notes ?? [];
  }
  return session;
}

/** 四个声部都在建议音域内、间距正常的一个和弦。 */
function cleanVoicing(): SatbSession {
  return sessionWith({
    soprano: [note("s1", 0, 72)],
    alto: [note("a1", 0, 67)],
    tenor: [note("t1", 0, 60)],
    bass: [note("b1", 0, 48)],
  });
}

function run(
  session: SatbSession,
  mutate?: (profile: ReturnType<typeof createDefaultRuleProfile>) => void,
) {
  const profile = createDefaultRuleProfile();
  mutate?.(profile);
  return runHarmonyRules({ session, profile, revision: 1 });
}

function only(result: ReturnType<typeof run>, ruleId: string) {
  return result.diagnostics.filter((item) => item.ruleId === ruleId);
}

describe("A 组：声部与织体", () => {
  it("音域越界按 profile 的实际上下界报告", () => {
    const low = sessionWith({ soprano: [note("s1", 0, 58)] });
    const [produced] = only(run(low), "voice.range");

    expect(produced.catalogNumber).toBe("A.1");
    expect(produced.severity).toBe("warning");
    expect(produced.params).toMatchObject({
      midi: 58,
      minimum: 60,
      maximum: 81,
    });
    expect(produced.messageKey).toBe("voice.range");
  });

  it("自定义音域立即改变结论", () => {
    const low = sessionWith({ soprano: [note("s1", 0, 58)] });

    expect(only(run(low), "voice.range")).toHaveLength(1);
    const widened = run(low, (profile) => {
      profile.shared.voiceRanges.soprano = { minMidi: 58, maxMidi: 81 };
    });
    expect(only(widened, "voice.range")).toEqual([]);
  });

  it("颠倒的音域配置被规范化回默认值", () => {
    const low = sessionWith({ soprano: [note("s1", 0, 58)] });
    const inverted = run(low, (profile) => {
      profile.shared.voiceRanges.soprano = { minMidi: 100, maxMidi: 40 };
    });

    expect(only(inverted, "voice.range")[0].params).toMatchObject({
      minimum: 60,
      maximum: 81,
    });
  });

  it("同声部音符重叠报错", () => {
    const session = sessionWith({
      soprano: [note("s1", 0, 72, PPQ), note("s2", PPQ / 2, 74, PPQ)],
    });
    const [produced] = only(run(session), "voice.polyphonic-overlap");

    expect(produced.catalogNumber).toBe("A.2");
    expect(produced.severity).toBe("error");
    expect(produced.noteIds).toEqual(["s1", "s2"]);
    expect(produced.endTick).toBe(PPQ);
  });

  it("相邻声部交叉报错、上三声部超八度给出警告", () => {
    const crossed = sessionWith({
      soprano: [note("s1", 0, 60)],
      alto: [note("a1", 0, 64)],
      tenor: [note("t1", 0, 55)],
      bass: [note("b1", 0, 48)],
    });
    const crossing = only(run(crossed), "voice.crossing");
    expect(crossing[0].catalogNumber).toBe("A.3");
    expect(crossing[0].severity).toBe("error");
    expect(crossing[0].params).toMatchObject({ semitones: 4 });

    const wide = sessionWith({
      soprano: [note("s1", 0, 79)],
      alto: [note("a1", 0, 60)],
      tenor: [note("t1", 0, 53)],
      bass: [note("b1", 0, 41)],
    });
    const spacing = only(run(wide), "voice.upper-spacing");
    expect(spacing[0].catalogNumber).toBe("A.4");
    expect(spacing[0].severity).toBe("warning");
    expect(spacing[0].params).toMatchObject({ semitones: 19 });
    // 男高音与男低音之间允许超过八度。
    expect(spacing).toHaveLength(1);
  });

  it("严格四部织体下缺声部给建议，关闭开关后不再提示", () => {
    const session = sessionWith({
      soprano: [note("s1", 0, 72)],
      tenor: [note("t1", 0, 60)],
      bass: [note("b1", 0, 48)],
    });
    session.chordTrack.regions = [chord("tonic", 0, 1)];

    const [produced] = only(run(session), "voice.incomplete-satb");
    expect(produced.catalogNumber).toBe("A.5");
    expect(produced.severity).toBe("suggestion");
    expect(produced.params).toMatchObject({ missingVoices: "alto" });

    const relaxed = sessionWith({
      soprano: [note("s1", 0, 72)],
      tenor: [note("t1", 0, 60)],
      bass: [note("b1", 0, 48)],
    });
    relaxed.chordTrack.regions = [chord("tonic", 0, 1)];
    relaxed.voiceSettings.strictFourPartTexture = false;
    expect(only(run(relaxed), "voice.incomplete-satb")).toEqual([]);
  });

  it("干净的四声部不产诊断", () => {
    const result = run(cleanVoicing());

    expect(result.diagnostics).toEqual([]);
    // 未移植的规则仍然逐条出现在跳过列表里。
    expect(
      result.skips.filter((skip) => skip.reason === "not-ported").length,
    ).toBe(67 - 10);
  });

  it("关闭的规则只产 disabled 跳过、不参与执行", () => {
    const result = run(
      sessionWith({ soprano: [note("s1", 0, 58)] }),
      (profile) => {
        profile.builtin["voice.range"] = { severity: "off", enabled: false };
      },
    );

    expect(only(result, "voice.range")).toEqual([]);
    expect(result.skips).toContainEqual({
      ruleId: "voice.range",
      catalogNumber: "A.1",
      reason: "disabled",
    });
  });

  it("严重度跟随 profile", () => {
    const result = run(
      sessionWith({ soprano: [note("s1", 0, 58)] }),
      (profile) => {
        profile.builtin["voice.range"] = { severity: "error", enabled: true };
      },
    );

    expect(only(result, "voice.range")[0].severity).toBe("error");
  });
});
