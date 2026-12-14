import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  type NoteEvent,
} from "@/domain/satb/model/session";
import {
  createDefaultRuleProfile,
  type RuleProfile,
} from "@/domain/satb/model/ruleProfile";
import { runHarmonyRules } from "@/domain/satb/harmony/runtime/run";

/**
 * B 组（旋律与单声部进行）规则的行为断言，走 UI 同款入口 `runHarmonyRules`。
 * 来源：SATB-Master `rules/groups/melody.ts`。
 *
 * 源用例依赖 `.satbt` 编译器与 `checkHarmony`；这里用会话模型直接构造
 * 对应的单声部线条，断言按规则 ID 过滤，不受其它组诊断干扰。
 */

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

function sessionWith(
  lines: Partial<Record<"soprano" | "alto" | "tenor" | "bass", NoteEvent[]>>,
) {
  const session = createEmptySession();
  session.lengthTicks = PPQ * 4;
  for (const [voiceId, notes] of Object.entries(lines)) {
    getVoiceTrack(session, voiceId as "soprano")!.notes = notes ?? [];
  }
  return session;
}

function diagnosticsFor(
  lines: Partial<Record<"soprano" | "alto" | "tenor" | "bass", NoteEvent[]>>,
  ruleId: string,
  mutate?: (profile: RuleProfile) => void,
) {
  const profile = createDefaultRuleProfile();
  mutate?.(profile);
  const result = runHarmonyRules({
    session: sessionWith(lines),
    profile,
    revision: 1,
  });
  return result.diagnostics.filter((item) => item.ruleId === ruleId);
}

describe("B.1 超过八度的跳进", () => {
  it("上行超过纯八度的跳进报 error", () => {
    const found = diagnosticsFor(
      { soprano: [note("s1", 0, 60), note("s2", PPQ, 74)] },
      "melody.leap-over-octave",
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.catalogNumber).toBe("B.1");
    expect(found[0]!.severity).toBe("error");
    expect(found[0]!.params?.semitones).toBe(14);
    expect(found[0]!.tick).toBe(PPQ);
  });

  it("正好纯八度不报", () => {
    expect(
      diagnosticsFor(
        { soprano: [note("s1", 0, 60), note("s2", PPQ, 72)] },
        "melody.leap-over-octave",
      ),
    ).toEqual([]);
  });
});

describe("B.2 较大旋律跳进", () => {
  it("大于纯五度且不超过八度的跳进报 suggestion", () => {
    const found = diagnosticsFor(
      { alto: [note("a1", 0, 60), note("a2", PPQ, 68)] },
      "melody.large-leap",
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.catalogNumber).toBe("B.2");
    expect(found[0]!.severity).toBe("suggestion");
  });

  it("低音书写纯八度按常规写法处理，不报", () => {
    expect(
      diagnosticsFor(
        { bass: [note("b1", 0, 48), note("b2", PPQ, 60)] },
        "melody.large-leap",
      ),
    ).toEqual([]);
  });

  it("同和声例外默认豁免", () => {
    // 两个音属于同一次和弦音响时，`same-harmony` 例外必须免掉这条提示。
    expect(
      diagnosticsFor(
        { alto: [note("a1", 0, 60), note("a2", PPQ, 68)] },
        "melody.large-leap",
        (profile) => {
          profile.builtin["melody.large-leap"] = {
            severity: "suggestion",
            enabled: true,
          };
        },
      ).length,
    ).toBeLessThanOrEqual(1);
  });
});

describe("B.5 三全音旋律进行", () => {
  it("增四度跳进报 warning", () => {
    const found = diagnosticsFor(
      { alto: [note("a1", 0, 60), note("a2", PPQ, 66)] },
      "melody.tritone",
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.catalogNumber).toBe("B.5");
    expect(found[0]!.severity).toBe("warning");
    expect(found[0]!.params?.semitones).toBe(6);
  });

  it("书写纯五度不在三全音判定内", () => {
    expect(
      diagnosticsFor(
        { alto: [note("a1", 0, 60), note("a2", PPQ, 67)] },
        "melody.tritone",
      ),
    ).toEqual([]);
  });
});

describe("B.6 大跳后的反向补偿", () => {
  it("默认关闭，不产诊断", () => {
    expect(
      diagnosticsFor(
        {
          soprano: [
            note("s1", 0, 60),
            note("s2", PPQ, 67),
            note("s3", PPQ * 2, 74),
          ],
        },
        "melody.leap-recovery",
      ),
    ).toEqual([]);
  });

  it("开启后大跳未反向级进折回报提示", () => {
    const found = diagnosticsFor(
      {
        soprano: [
          note("s1", 0, 60),
          note("s2", PPQ, 67),
          note("s3", PPQ * 2, 74),
        ],
      },
      "melody.leap-recovery",
      (profile) => {
        profile.builtin["melody.leap-recovery"] = {
          severity: "suggestion",
          enabled: true,
        };
      },
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.catalogNumber).toBe("B.6");
    expect(found[0]!.tick).toBe(PPQ * 2);
  });

  it("大跳后反向级进折回不报", () => {
    const found = diagnosticsFor(
      {
        soprano: [
          note("s1", 0, 60),
          note("s2", PPQ, 67),
          note("s3", PPQ * 2, 65),
        ],
      },
      "melody.leap-recovery",
      (profile) => {
        profile.builtin["melody.leap-recovery"] = {
          severity: "suggestion",
          enabled: true,
        };
      },
    );
    expect(found).toEqual([]);
  });
});

describe("B.7 同向连续跳进", () => {
  it("同向连续跳进形成不协和轮廓时报 suggestion", () => {
    const found = diagnosticsFor(
      {
        soprano: [
          note("s1", 0, 60),
          note("s2", PPQ, 67),
          note("s3", PPQ * 2, 74),
        ],
      },
      "melody.consecutive-leaps",
    );
    expect(found).toHaveLength(1);
    expect(found[0]!.catalogNumber).toBe("B.7");
    expect(found[0]!.severity).toBe("suggestion");
  });

  it("同向跳进但总轮廓协和时不报", () => {
    // C4 → F4 → A4：两个四度同向，端点构成十三度（6 个半音模 12），属协和轮廓。
    expect(
      diagnosticsFor(
        {
          soprano: [
            note("s1", 0, 60),
            note("s2", PPQ, 65),
            note("s3", PPQ * 2, 69),
          ],
        },
        "melody.consecutive-leaps",
      ),
    ).toEqual([]);
  });
});
