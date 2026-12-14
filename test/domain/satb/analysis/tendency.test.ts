import { describe, expect, it } from "vitest";
import type {
  AnalysisNote,
  AnalysisSlice,
} from "@/domain/satb/harmony/analysis/types";
import {
  doublesMoveAgainstAlteration,
  keepsWrittenMember,
  matchesWrittenChord,
  respeltDegrees,
  resolvesInVoice,
  resolvesMaskedStep,
} from "@/domain/satb/harmony/facts/tendencyResolution";

/**
 * 倾向音解决的实写判定（纯函数部分）。
 * 来源：SATB-Master `harmony/facts/tendencyResolution.ts`。
 */

function note(
  id: string,
  step: "C" | "D" | "E" | "F" | "G" | "A" | "B",
  octave: number,
  startTick = 0,
  durationTicks = 960,
  alter: -1 | 0 | 1 = 0,
  nonChordToneRole?: "passing" | "neighbor" | "suspension" | "retardation",
): AnalysisNote {
  return {
    id,
    startTick,
    durationTicks,
    pitch: { step, alter, octave },
    velocity: 80,
    locked: false,
    spellingSource: "manual",
    ...(nonChordToneRole ? { nonChordToneRole } : {}),
  };
}

function frame(
  tick: number,
  notes: AnalysisSlice["notes"],
): Pick<AnalysisSlice, "tick" | "notes"> {
  return { tick, notes };
}

describe("声部内解决", () => {
  it("级进下行的落音在目标音上成立，方向不符则失败", () => {
    const before = frame(0, { soprano: note("b", "D", 5, 0) });
    const after = frame(960, { soprano: note("a", "C", 5, 960) });

    expect(
      resolvesInVoice(before, after, "soprano", { step: "C", alter: 0 }, -1),
    ).toBe(true);
    expect(
      resolvesInVoice(before, after, "soprano", { step: "C", alter: 0 }, 1),
    ).toBe(false);
  });

  it("下行允许全音（两半音），上行只接受半音", () => {
    const before = frame(0, { alto: note("b", "E", 4, 0) });
    const down = frame(960, { alto: note("a", "D", 4, 960) });
    const up = frame(960, { alto: note("a", "F", 4, 960) });

    expect(
      resolvesInVoice(before, down, "alto", { step: "D", alter: 0 }, -1),
    ).toBe(true);
    expect(
      resolvesInVoice(before, up, "alto", { step: "F", alter: 0 }, 1),
    ).toBe(true);
    // 上行全音（E→F♯）不算半音解决
    const upWhole = frame(960, { alto: note("a", "F", 4, 960, 960, 1) });
    expect(
      resolvesInVoice(before, upWhole, "alto", { step: "F", alter: 1 }, 1),
    ).toBe(false);
    // 同度半音变化（E→E♯）不是级进
    const chromatic = frame(960, { alto: note("a", "E", 4, 960, 960, 1) });
    expect(
      resolvesInVoice(before, chromatic, "alto", { step: "E", alter: 1 }, 1),
    ).toBe(false);
  });

  it("被掩蔽的半音级进要求两端都没有非和弦音角色", () => {
    const before = frame(0, { tenor: note("b", "A", 3, 0) });
    const after = frame(960, { tenor: note("a", "B", 3, 960, 960, -1) });
    const masked = frame(960, {
      tenor: note("a", "B", 3, 960, 960, -1, "passing"),
    });

    expect(
      resolvesMaskedStep(
        before,
        after,
        "tenor",
        { step: "A", alter: 0 },
        { step: "B", alter: -1 },
        1,
      ),
    ).toBe(true);
    expect(
      resolvesMaskedStep(
        before,
        masked,
        "tenor",
        { step: "A", alter: 0 },
        { step: "B", alter: -1 },
        1,
      ),
    ).toBe(false);
  });

  it("保持成员要求同拼写，且要么同 id，要么首尾相接", () => {
    const before = frame(0, { bass: note("b", "C", 3, 0) });
    const tied = frame(960, { bass: note("b", "C", 3, 0, 1920) });
    const reattacked = frame(960, { bass: note("c", "C", 3, 960) });

    expect(keepsWrittenMember(before, tied, "bass")).toBe(true);
    expect(keepsWrittenMember(before, reattacked, "bass")).toBe(true);
  });
});

describe("实写和声判定", () => {
  it("无标记时接受实写读法，标记冲突时拒绝", () => {
    const slice = {
      completeSatb: true,
      notes: {
        bass: note("c", "C", 3),
        tenor: note("e", "E", 3),
        alto: note("g", "G", 4),
        soprano: note("c", "C", 5),
      },
    } as unknown as AnalysisSlice;

    expect(matchesWrittenChord(slice, { step: "C", alter: 0 }, "major")).toBe(
      true,
    );
    expect(matchesWrittenChord(slice, { step: "C", alter: 0 }, "minor")).toBe(
      false,
    );
  });

  it("变化音加倍时，另一声部必须向相反方向级进", () => {
    const before = {
      notes: {
        soprano: note("s", "C", 5, 0),
        alto: note("a", "E", 4, 0),
      },
    };
    const good = {
      notes: {
        soprano: note("s2", "C", 5, 960, 960, 1),
        alto: note("a2", "D", 4, 960),
      },
    };
    const stay = {
      notes: {
        soprano: note("s2", "C", 5, 960, 960, 1),
        alto: note("a2", "E", 4, 960),
      },
    };

    expect(
      doublesMoveAgainstAlteration(
        before,
        good as never,
        "soprano",
        {
          step: "E",
          alter: 0,
        },
        1,
      ),
    ).toBe(true);
    expect(
      doublesMoveAgainstAlteration(
        before,
        stay as never,
        "soprano",
        {
          step: "E",
          alter: 0,
        },
        1,
      ),
    ).toBe(false);
  });

  it("重拼度数：大调里二度与四度升号，六度与五度保持", () => {
    const degrees = respeltDegrees({
      tonic: { step: "C", alter: 0 },
      mode: "major",
    });

    expect(degrees.raisedSecond).toEqual({ step: "D", alter: 1 });
    expect(degrees.raisedFourth).toEqual({ step: "F", alter: 1 });
    expect(degrees.sixth).toEqual({ step: "A", alter: 0 });
    expect(degrees.dominant).toEqual({ step: "G", alter: 0 });
  });
});
