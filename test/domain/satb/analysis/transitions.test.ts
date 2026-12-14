import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getVoiceTrack,
  type NoteEvent,
} from "@/domain/satb/model/session";
import {
  buildHarmonySpans,
  buildSlices,
  keyAtTick,
} from "@/domain/satb/harmony/analysis/slices";
import {
  buildMelodyTransitions,
  buildSliceTransitions,
  sameHarmonyAtTicks,
} from "@/domain/satb/harmony/analysis/transitions";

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

function sessionWithMelodies() {
  const session = createEmptySession();
  session.lengthTicks = PPQ * 3;
  getVoiceTrack(session, "soprano")!.notes = [
    note("s1", 0, 72),
    // 第二个音符只有半拍，与第三个之间留出空隙
    note("s2", PPQ, 74, PPQ / 2),
    note("s3", PPQ * 2, 76),
  ];
  getVoiceTrack(session, "alto")!.notes = [note("a1", 0, 65, PPQ * 3)];
  return session;
}

describe("切片转换", () => {
  it("记录变化的声部与连续性", () => {
    const session = sessionWithMelodies();
    const { slices } = buildSlices(session);
    const { sliceSpanIds } = buildHarmonySpans(slices);
    const transitions = buildSliceTransitions(slices, sliceSpanIds);

    // 边界：0 / 960（s1 结束）/ 1440（s2 结束）/ 1920（s3 起）/ 2880
    expect(transitions).toHaveLength(3);
    expect(transitions[0]).toMatchObject({
      id: "slice-transition:0->1",
      contiguous: true,
      sameKey: true,
      changedVoiceIds: ["soprano"],
    });
    // 空隙切片里高音部没有活跃音符，仍算「变化」
    expect(transitions[1].changedVoiceIds).toEqual(["soprano"]);
    expect(transitions[2].changedVoiceIds).toEqual(["soprano"]);
  });

  it("没有和弦时不认为同和声", () => {
    const session = sessionWithMelodies();
    const { slices } = buildSlices(session);
    const { sliceSpanIds } = buildHarmonySpans(slices);
    const transitions = buildSliceTransitions(slices, sliceSpanIds);
    expect(transitions.every((item) => item.sameHarmony === false)).toBe(true);
  });
});

describe("旋律转换", () => {
  it("按声部生成相邻起奏的转换，并标注连续性与书写音程", () => {
    const session = sessionWithMelodies();
    const { slices, notesByVoice } = buildSlices(session);
    const { harmonySpans } = buildHarmonySpans(slices);
    const transitions = buildMelodyTransitions({
      project: session,
      notesByVoice,
      harmonySpans,
    });

    const soprano = transitions.filter((item) => item.voiceId === "soprano");
    expect(soprano).toHaveLength(2);
    expect(soprano[0]).toMatchObject({
      id: "melody-transition:soprano:s1->s2",
      contiguous: true,
      sameKey: true,
    });
    expect(soprano[0].writtenInterval).toMatchObject({
      diatonicSteps: 1,
      semitones: 2,
    });
    expect(soprano[1].contiguous).toBe(false);
    // 单音符声部没有转换
    expect(transitions.some((item) => item.voiceId === "alto")).toBe(false);
  });

  it("调号变更会让 sameKey 为假", () => {
    const session = sessionWithMelodies();
    session.keyEvents.push({
      id: "key-g",
      tick: PPQ,
      tonic: { step: "G", alter: 0 },
      mode: "major",
    });
    const { slices, notesByVoice } = buildSlices(session);
    const { harmonySpans } = buildHarmonySpans(slices);
    const transitions = buildMelodyTransitions({
      project: session,
      notesByVoice,
      harmonySpans,
    });
    const soprano = transitions.filter((item) => item.voiceId === "soprano");
    expect(soprano[0].sameKey).toBe(false);
    expect(keyAtTick(session.keyEvents, PPQ).tonic).toEqual({
      step: "G",
      alter: 0,
    });
  });

  it("和声区段覆盖两端时判定为同和声", () => {
    const spans = [
      {
        id: "harmony-span-1",
        fromTick: 0,
        toTick: PPQ * 4,
        regionIds: [],
        sliceIndices: [],
        identityKey: "k",
        status: "complete" as const,
      },
    ];
    expect(sameHarmonyAtTicks(spans, 0, PPQ)).toBe(true);
    expect(sameHarmonyAtTicks(spans, PPQ, PPQ * 5)).toBe(false);
  });
});
