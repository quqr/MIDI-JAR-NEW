import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import type { CadenceAnnotation } from "@/domain/satb/model/cadence";
import {
  resolveChordIdentity,
  semanticsFromChordDraft,
  type ChordDraft,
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
  buildHarmonySpans,
  buildSlices,
  keyAtTick,
} from "@/domain/satb/harmony/analysis/slices";

const C_MAJOR = {
  tonic: { step: "C", alter: 0 },
  mode: "major",
} as const;

function chord(
  id: string,
  startTick: number,
  durationTicks: number,
  options: { degree?: 1 | 2 | 5; confidence?: "certain" | "ambiguous" } = {},
): ChordRegion {
  const draft: ChordDraft = {
    degree: options.degree ?? 1,
    degreeAlteration: 0,
    quality: "major",
    inversion: 0,
    localKey: C_MAJOR,
    source: "manual",
    confidence: options.confidence ?? "certain",
  };
  return {
    id,
    startTick,
    durationTicks,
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
    velocity: 90,
    locked: false,
    spellingSource: "manual",
  };
}

function sessionWith(options: {
  lengthTicks?: number;
  chords?: ChordRegion[];
  notes?: Partial<Record<"soprano" | "alto" | "tenor" | "bass", NoteEvent[]>>;
  keyChanges?: { tick: number; tonic: { step: string; alter: number } }[];
}): SatbSession {
  const session = createEmptySession();
  session.lengthTicks = options.lengthTicks ?? PPQ * 2;
  session.chordTrack.regions = options.chords ?? [];
  session.chordTrack.cadenceAnnotations = [] as CadenceAnnotation[];
  for (const [voice, notes] of Object.entries(options.notes ?? {})) {
    const track = getVoiceTrack(session, voice as "soprano");
    if (track) track.notes = notes;
  }
  for (const change of options.keyChanges ?? []) {
    session.keyEvents.push({
      id: `key-${change.tick}`,
      tick: change.tick,
      tonic: change.tonic as { step: "G"; alter: 0 },
      mode: "major",
    });
  }
  return session;
}

describe("分析切片", () => {
  it("在音符与和弦的起止点切割，半开区间首尾相接", () => {
    const session = sessionWith({
      notes: { soprano: [note("s1", 0, 72, PPQ)] },
      chords: [chord("c1", 0, PPQ * 2)],
    });
    const { slices, notesByVoice } = buildSlices(session);

    expect(slices.map((slice) => [slice.tick, slice.endTick])).toEqual([
      [0, PPQ],
      [PPQ, PPQ * 2],
    ]);
    expect(slices[0].continuity).toBe("project-start");
    expect(slices[1].continuity).toBe("continuous");
    expect(notesByVoice.soprano).toHaveLength(1);
    expect(slices[0].notes.soprano?.id).toBe("s1");
    // 音符结束后不再活跃，但和弦仍覆盖第二个切片。
    expect(slices[1].notes.soprano).toBeUndefined();
    expect(slices[1].chord?.id).toBe("c1");
  });

  it("记录每个切片的起奏声部", () => {
    const session = sessionWith({
      notes: {
        soprano: [note("s1", 0, 72, PPQ * 2)],
        alto: [note("a1", 0, 65), note("a2", PPQ, 67)],
      },
    });
    const { slices } = buildSlices(session);
    expect(slices[0].attackVoiceIds).toEqual(["soprano", "alto"]);
    expect(slices[1].attackVoiceIds).toEqual(["alto"]);
  });

  it("只有四声部同时发声时 completeSatb 才为真", () => {
    const full = sessionWith({
      notes: {
        soprano: [note("s1", 0, 72)],
        alto: [note("a1", 0, 65)],
        tenor: [note("t1", 0, 60)],
        bass: [note("b1", 0, 48)],
      },
    });
    expect(buildSlices(full).slices[0].completeSatb).toBe(true);

    const partial = sessionWith({ notes: { soprano: [note("s1", 0, 72)] } });
    expect(buildSlices(partial).slices[0].completeSatb).toBe(false);
  });

  it("调号变更处单独切一刀", () => {
    const session = sessionWith({
      chords: [chord("c1", 0, PPQ * 2)],
      keyChanges: [{ tick: PPQ, tonic: { step: "G", alter: 0 } }],
    });
    const { slices } = buildSlices(session);
    expect(slices.map((slice) => slice.tick)).toEqual([0, PPQ]);
    expect(slices[0].key.tonic).toEqual({ step: "C", alter: 0 });
    expect(slices[1].key.tonic).toEqual({ step: "G", alter: 0 });
  });

  it("keyAtTick 取最后一个不晚于 tick 的事件，缺少锚点时抛错", () => {
    const session = sessionWith({
      keyChanges: [{ tick: PPQ, tonic: { step: "G", alter: 0 } }],
    });
    expect(keyAtTick(session.keyEvents, 0).tonic.step).toBe("C");
    expect(keyAtTick(session.keyEvents, PPQ).tonic.step).toBe("G");
    expect(() => keyAtTick([], 0)).toThrow();
  });
});

describe("和声区段", () => {
  it("连续同调同身份的和弦合并为一个区段", () => {
    const session = sessionWith({
      chords: [chord("c1", 0, PPQ), chord("c2", PPQ, PPQ)],
    });
    const { slices } = buildSlices(session);
    const { harmonySpans, sliceSpanIds, chordSpanIds } =
      buildHarmonySpans(slices);

    expect(harmonySpans).toHaveLength(1);
    expect(harmonySpans[0]).toMatchObject({
      fromTick: 0,
      toTick: PPQ * 2,
      regionIds: ["c1", "c2"],
      sliceIndices: [0, 1],
    });
    expect(sliceSpanIds.get(0)).toBe("harmony-span-1");
    expect(chordSpanIds.get("c2")).toEqual(["harmony-span-1"]);
  });

  it("单个和弦内部的调号变化必须切断区段", () => {
    const session = sessionWith({
      chords: [chord("c1", 0, PPQ * 2)],
      keyChanges: [{ tick: PPQ, tonic: { step: "G", alter: 0 } }],
    });
    const { harmonySpans } = buildHarmonySpans(buildSlices(session).slices);
    expect(harmonySpans.map((span) => [span.fromTick, span.toTick])).toEqual([
      [0, PPQ],
      [PPQ, PPQ * 2],
    ]);
  });

  it("确定性差异不合并：歧义语义单独成段并标 ambiguous", () => {
    const session = sessionWith({
      chords: [
        chord("c1", 0, PPQ, { confidence: "certain" }),
        chord("c2", PPQ, PPQ, { confidence: "ambiguous" }),
      ],
    });
    const { harmonySpans } = buildHarmonySpans(buildSlices(session).slices);
    expect(harmonySpans.map((span) => span.status)).toEqual([
      "complete",
      "ambiguous",
    ]);
  });

  it("不同和弦身份各自成段", () => {
    const session = sessionWith({
      chords: [
        chord("c1", 0, PPQ, { degree: 1 }),
        chord("c2", PPQ, PPQ, { degree: 5 }),
      ],
    });
    const { harmonySpans } = buildHarmonySpans(buildSlices(session).slices);
    expect(harmonySpans).toHaveLength(2);
  });

  it("没有和弦的切片不参与成段，但区段仍记录进入/退出转换索引", () => {
    const session = sessionWith({
      chords: [chord("c1", PPQ, PPQ)],
      notes: { soprano: [note("s1", 0, 72, PPQ)] },
    });
    const { slices } = buildSlices(session);
    const { harmonySpans } = buildHarmonySpans(slices);
    expect(harmonySpans).toHaveLength(1);
    expect(harmonySpans[0].entryTransitionIndex).toBe(0);
    expect(harmonySpans[0].sliceIndices).toEqual([1]);
  });
});
