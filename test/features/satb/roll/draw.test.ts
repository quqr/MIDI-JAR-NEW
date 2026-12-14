import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import { createEmptySession, getVoiceTrack } from "@/domain/satb/model/session";
import { buildMeasures } from "@/domain/satb/model/time";
import { computeNoteRects } from "@/features/satb/roll/layout";
import { readRollPalette } from "@/features/satb/roll/theme";
import { drawGrid } from "@/features/satb/roll/draw/grid";
import { drawAxis } from "@/features/satb/roll/draw/axis";
import { drawNotes } from "@/features/satb/roll/draw/notes";
import {
  drawEditableRanges,
  drawPlayhead,
  drawSelectionBox,
} from "@/features/satb/roll/draw/overlays";
import {
  HEADER_HEIGHT,
  createViewportMetrics,
} from "@/features/satb/roll/viewport";

/** 记录调用的假 Canvas 上下文：只验证绘制流程不抛错、不越界。 */
function fakeContext() {
  const calls: string[] = [];
  const target: Record<string, unknown> = {};
  const proxy = new Proxy(target, {
    get: (obj, prop: string) => {
      if (prop in obj) return obj[prop];
      return (..._args: unknown[]) => {
        calls.push(prop);
      };
    },
    set: (obj, prop: string, value) => {
      obj[prop] = value;
      return true;
    },
  });
  return { ctx: proxy as unknown as CanvasRenderingContext2D, calls };
}

function populatedSession() {
  const session = createEmptySession();
  getVoiceTrack(session, "soprano")!.notes = [
    {
      id: "s1",
      startTick: 0,
      durationTicks: PPQ,
      pitch: spellMidi(72),
      velocity: 90,
      locked: false,
      spellingSource: "manual",
    },
  ];
  session.editableRanges = [
    {
      id: "r1",
      voiceIds: ["alto"],
      fromTick: 0,
      toTick: PPQ * 2,
      editable: false,
    },
  ];
  return session;
}

describe("卷帘绘制", () => {
  it("网格、音符与覆盖层都能完成一次绘制", () => {
    const session = populatedSession();
    const palette = readRollPalette();
    const metrics = createViewportMetrics(session.lengthTicks, PPQ, 90);
    const measures = buildMeasures(session, PPQ);
    const { ctx, calls } = fakeContext();
    const layouts = computeNoteRects(session, 90);

    drawGrid({
      ctx,
      width: metrics.timelineWidth,
      height: metrics.totalHeight,
      measures,
      palette,
      ppq: PPQ,
      pixelsPerBeat: 90,
    });
    drawEditableRanges(ctx, session, palette, PPQ, 90, metrics.totalHeight);
    drawNotes({
      ctx,
      layouts,
      palette,
      selectedIds: new Set(["s1"]),
      activeTrackId: "soprano",
      lockedIds: new Set(),
    });
    drawPlayhead(ctx, PPQ, palette, PPQ, 90, metrics.totalHeight);
    drawSelectionBox(
      ctx,
      { x: 60, y: HEADER_HEIGHT, width: 120, height: 40 },
      palette,
    );

    expect(calls).toContain("fillRect");
    expect(calls).toContain("roundRect");
    expect(calls).toContain("strokeRect");
  });

  it("空会话也能绘制且不产生音符", () => {
    const session = createEmptySession();
    const palette = readRollPalette();
    const { ctx, calls } = fakeContext();
    const measures = buildMeasures(session, PPQ);
    drawGrid({
      ctx,
      width: 920,
      height: 300,
      measures,
      palette,
      ppq: PPQ,
      pixelsPerBeat: 90,
    });
    drawNotes({
      ctx,
      layouts: [],
      palette,
      selectedIds: new Set(),
      activeTrackId: "soprano",
      lockedIds: new Set(),
    });
    expect(calls.length).toBeGreaterThan(0);
  });

  it("固定层按滚动位移只绘制可见键行", () => {
    const session = populatedSession();
    const palette = readRollPalette();
    const measures = buildMeasures(session, PPQ);
    const { ctx, calls } = fakeContext();

    drawAxis({
      ctx,
      width: 900,
      height: 600,
      measures,
      palette,
      ppq: PPQ,
      pixelsPerBeat: 90,
      scrollLeft: 240,
      scrollTop: 400,
    });

    expect(calls).toContain("fillText");
    const fills = calls.filter((name) => name === "fillRect").length;
    expect(fills).toBeGreaterThan(0);
    // 128 行里只有视口高度内的行会被绘制。
    expect(fills).toBeLessThan(64);
  });
});
