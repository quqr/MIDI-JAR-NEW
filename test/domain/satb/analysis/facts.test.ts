import { describe, expect, it } from "vitest";
import type { ChordIdentity } from "@/domain/satb/model/chord";
import type {
  AnalysisNote,
  AnalysisSlice,
} from "@/domain/satb/harmony/analysis/types";
import {
  belongsToWrittenHarmony,
  crossesWrittenBoundary,
  structuralOrnamentNotes,
  writtenStepDirection,
  type WrittenOrnament,
} from "@/domain/satb/harmony/facts/ornamentalMotion";
import {
  hasCompleteWrittenTertianVoicing,
  readSoundingTertianIdentity,
  soundsCompleteWrittenChord,
} from "@/domain/satb/harmony/facts/writtenVoicing";
import {
  observeVoicePairMotion,
  writtenPerfectClass,
} from "@/domain/satb/harmony/facts/voicePairMotion";

/**
 * 实写声部事实的纯函数部分。
 * 来源：SATB-Master `harmony/facts/{ornamentalMotion,writtenVoicing,voicePairMotion}.ts`。
 */

function note(
  id: string,
  step: "C" | "D" | "E" | "F" | "G" | "A" | "B",
  octave: number,
  startTick = 0,
  durationTicks = 960,
  alter: -1 | 0 | 1 = 0,
): AnalysisNote {
  return {
    id,
    startTick,
    durationTicks,
    pitch: { step, alter, octave },
    velocity: 80,
    locked: false,
    spellingSource: "manual",
  };
}

const cMajor: ChordIdentity = {
  root: { step: "C", alter: 0 },
  bass: { step: "C", alter: 0 },
  structure: {
    kind: "tertian",
    quality: "major",
    extensions: [],
    alterations: [],
  },
};

describe("实写装饰运动工具", () => {
  it("级进方向：二度返回 ±1，三度与不连续都返回 0", () => {
    const from = note("a", "C", 4, 0);
    const step = note("b", "D", 4, 960);
    const skip = note("c", "E", 4, 960);
    const gap = note("d", "D", 4, 2000);

    expect(writtenStepDirection(from, step)).toBe(1);
    expect(writtenStepDirection(from, skip)).toBe(0);
    expect(writtenStepDirection(from, gap)).toBe(0);
  });

  it("半音级进在 chromatic 开启时仍算级进", () => {
    const from = note("a", "C", 4, 0);
    const to = note("b", "C", 4, 960, 960, 1);

    expect(writtenStepDirection(from, to)).toBe(1);
    expect(writtenStepDirection(from, to, false)).toBe(0);
  });

  it("切点判定为左开右闭", () => {
    expect(crossesWrittenBoundary([960], 0, 960)).toBe(true);
    expect(crossesWrittenBoundary([960], 960, 1920)).toBe(false);
    expect(crossesWrittenBoundary([{ tick: 480 }], 0, 960)).toBe(true);
  });

  it("低音按和弦低音判定，其它声部按和弦成员判定", () => {
    expect(belongsToWrittenHarmony(cMajor, "bass", note("b", "C", 3))).toBe(
      true,
    );
    expect(belongsToWrittenHarmony(cMajor, "bass", note("e", "E", 3))).toBe(
      false,
    );
    expect(belongsToWrittenHarmony(cMajor, "alto", note("e", "E", 4))).toBe(
      true,
    );
    expect(belongsToWrittenHarmony(cMajor, "alto", note("f", "F", 4))).toBe(
      false,
    );
  });

  it("横向装饰音的结构替代音限定在属和弦成员内且不重复", () => {
    const ornament: WrittenOrnament = {
      voice: "alto",
      role: "passing",
      departure: { tick: 0, note: note("d", "C", 4, 0) },
      ornaments: [note("p", "D", 4, 960)],
      arrival: { tick: 1920, note: note("a", "E", 4, 1920) },
      entryTick: 0,
      crossedSliceTicks: [],
    };

    expect(
      structuralOrnamentNotes(ornament, cMajor).map((item) => item.id),
    ).toEqual(["d", "a"]);
    // 纵向装饰（延留）只取落点
    expect(
      structuralOrnamentNotes({ ...ornament, role: "suspension" }, cMajor).map(
        (item) => item.id,
      ),
    ).toEqual(["a"]);
  });
});

describe("实写和声完整性", () => {
  it("识别完整三和弦：成员齐全且低音正确", () => {
    const voices = [note("c", "C", 3), note("e", "E", 4), note("g", "G", 4)];

    expect(soundsCompleteWrittenChord(cMajor, voices, voices[0])).toBe(true);
    // 低音不对
    expect(soundsCompleteWrittenChord(cMajor, voices, voices[1])).toBe(false);
    // 缺三音
    expect(
      soundsCompleteWrittenChord(cMajor, [voices[0], voices[2]], voices[0]),
    ).toBe(false);
  });

  it("从实写音高反推三和弦，即使没有标记", () => {
    const slice = {
      completeSatb: true,
      notes: {
        bass: note("c", "C", 3),
        tenor: note("e", "E", 3),
        alto: note("g", "G", 4),
        soprano: note("c", "C", 5),
      },
    } as unknown as AnalysisSlice;

    expect(readSoundingTertianIdentity(slice)).toMatchObject({
      root: { step: "C", alter: 0 },
      structure: { kind: "tertian", quality: "major" },
    });
  });

  it("三音/四音叠置才可能构成完整实写三和弦或七和弦", () => {
    expect(
      hasCompleteWrittenTertianVoicing([
        { step: "C", alter: 0 },
        { step: "E", alter: 0 },
        { step: "G", alter: 0 },
      ]),
    ).toBe(true);
    // 只有两个音
    expect(
      hasCompleteWrittenTertianVoicing([
        { step: "C", alter: 0 },
        { step: "G", alter: 0 },
      ]),
    ).toBe(false);
    // 同音异名冲突
    expect(
      hasCompleteWrittenTertianVoicing([
        { step: "C", alter: 0 },
        { step: "B", alter: 1 },
        { step: "E", alter: 0 },
        { step: "G", alter: 0 },
      ]),
    ).toBe(false);
  });
});

describe("声部对运动", () => {
  it("纵音程按第一声部到第二声部取号，并记录各自方向", () => {
    const motion = observeVoicePairMotion(
      note("s1", "C", 5, 0),
      note("b1", "C", 3, 0),
      note("s2", "D", 5, 960),
      note("b2", "B", 2, 960),
    );

    // C5 → C3：下行两个八度，纵向音程记作 -14 度
    expect(motion.previousInterval).toMatchObject({
      diatonicSteps: -14,
      semitones: -24,
    });
    expect(motion.firstMotion).toBe("up");
    expect(motion.secondMotion).toBe("down");
  });

  it("纯五度与纯八度分类，其余返回 0", () => {
    expect(writtenPerfectClass({ diatonicSteps: 4, semitones: 7 })).toBe(5);
    expect(writtenPerfectClass({ diatonicSteps: 0, semitones: 0 })).toBe(8);
    expect(writtenPerfectClass({ diatonicSteps: -4, semitones: -7 })).toBe(5);
    expect(writtenPerfectClass({ diatonicSteps: 3, semitones: 5 })).toBe(0);
  });
});
