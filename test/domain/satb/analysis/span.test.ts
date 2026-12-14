import { describe, expect, it } from "vitest";
import type {
  AnalysisSlice,
  HarmonySpan,
} from "@/domain/satb/harmony/analysis/types";
import { analysisChordAtTick } from "@/domain/satb/harmony/analysis/lookup";
import {
  clipHarmonySpan,
  isCadential64Span,
  representativeChordAtSpan,
  sliceWithinSpan,
  spanEndpointSlice,
  writtenKeyAtTick,
} from "@/domain/satb/harmony/facts/span";

/**
 * 和声区段工具。
 * 来源：SATB-Master `harmony/facts/span.ts`。
 */

const key = {
  id: "k1",
  tick: 0,
  tonic: { step: "C" as const, alter: 0 as const },
  mode: "major" as const,
};

function slice(index: number, tick: number, endTick: number): AnalysisSlice {
  return {
    index,
    tick,
    endTick,
    notes: {},
    attackVoiceIds: [],
    key,
    completeSatb: false,
    continuity: tick === 0 ? "project-start" : "continuous",
  };
}

function span(overrides: Partial<HarmonySpan> = {}): HarmonySpan {
  return {
    id: "span-1",
    fromTick: 0,
    toTick: 960,
    regionIds: ["chord-1", "chord-2"],
    sliceIndices: [0, 1],
    identityKey: "C:maj",
    status: "complete",
    ...overrides,
  };
}

describe("和声区段工具", () => {
  it("按区段内的和弦 id 取代表和弦", () => {
    const chordById = new Map([
      ["chord-2", { id: "chord-2" }],
    ]) as unknown as ReadonlyMap<string, never>;

    expect(representativeChordAtSpan({ chordById }, span())).toMatchObject({
      id: "chord-2",
    });
  });

  it("写调取 tick 之前的最后一个调号；都在之后时退回首调号", () => {
    const analysis = {
      project: {
        keyEvents: [
          key,
          {
            ...key,
            id: "k2",
            tick: 960,
            tonic: { step: "G" as const, alter: 0 as const },
          },
        ],
      },
    };

    expect(writtenKeyAtTick(analysis, 480)).toMatchObject({ id: "k1" });
    expect(writtenKeyAtTick(analysis, 1440)).toMatchObject({ id: "k2" });
    expect(
      writtenKeyAtTick({ project: { keyEvents: [key] } }, -10),
    ).toMatchObject({
      id: "k1",
    });
  });

  it("区段端点切片取首/末索引", () => {
    const slices = [slice(0, 0, 480), slice(1, 480, 960)];
    expect(spanEndpointSlice(slices, span(), "first")?.tick).toBe(0);
    expect(spanEndpointSlice(slices, span(), "last")?.tick).toBe(480);
    expect(spanEndpointSlice(undefined, span(), "first")).toBeUndefined();
  });

  it("裁剪切片时丢弃被裁掉部分才产生的起奏与连续性", () => {
    const original: AnalysisSlice = {
      ...slice(2, 480, 1440),
      attackVoiceIds: ["soprano"],
      continuity: "continuous",
    };
    const trimmed = sliceWithinSpan(
      original,
      span({ fromTick: 960, toTick: 1440 }),
    );

    expect(trimmed).toMatchObject({
      tick: 960,
      endTick: 1440,
      attackVoiceIds: [],
    });
    expect(sliceWithinSpan(original, span({ fromTick: 0, toTick: 1920 }))).toBe(
      original,
    );
  });

  it("裁剪和声区段：完全包含原样返回，跨边界取交并重算 regionIds", () => {
    const slices = [slice(0, 0, 480), slice(1, 480, 960), slice(2, 960, 1440)];
    const wide = span({
      fromTick: 0,
      toTick: 1440,
      sliceIndices: [0, 1, 2],
      regionIds: ["a", "b"],
    });

    expect(clipHarmonySpan(wide, slices, 0, 2000)).toBe(wide);

    const clipped = clipHarmonySpan(wide, slices, 480, 1440);
    expect(clipped).toMatchObject({
      fromTick: 480,
      toTick: 1440,
      sliceIndices: [1, 2],
    });

    // 起点落在切片内部时按请求边界裁，不回退到切片起点
    expect(clipHarmonySpan(wide, slices, 100, 1440)).toMatchObject({
      fromTick: 100,
      toTick: 1440,
    });
    // 尾部超出最后一个切片能覆盖的范围 → 无法裁剪
    expect(
      clipHarmonySpan({ ...wide, sliceIndices: [0, 1] }, slices, 0, 1200),
    ).toBeUndefined();
    expect(clipHarmonySpan(wide, slices, 2000, 3000)).toBeUndefined();
  });

  it("识别终止四六：语义角色或解释标记任一成立", () => {
    expect(
      isCadential64Span(
        span({
          semantics: {
            interpretations: [
              {
                id: "i1",
                degree: 1,
                degreeAlteration: 0,
                source: "manual",
                confidence: "certain",
              },
            ],
            primaryInterpretationId: "i1",
            cadenceRole: "cadential64",
          } as never,
        }),
      ),
    ).toBe(true);
    expect(isCadential64Span(span())).toBe(false);
  });

  it("按 tick 取有效和弦区段（右开区间）", () => {
    const analysis = {
      project: {
        chordTrack: {
          regions: [
            { id: "c1", startTick: 0, durationTicks: 960 },
            { id: "c2", startTick: 960, durationTicks: 960 },
          ],
        },
      },
    };

    expect(analysisChordAtTick(analysis as never, 0)).toMatchObject({
      id: "c1",
    });
    expect(analysisChordAtTick(analysis as never, 959)).toMatchObject({
      id: "c1",
    });
    expect(analysisChordAtTick(analysis as never, 960)).toMatchObject({
      id: "c2",
    });
    expect(analysisChordAtTick(analysis as never, 1920)).toBeUndefined();
  });
});
