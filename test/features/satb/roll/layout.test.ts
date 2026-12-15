import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import { createEmptySession, getVoiceTrack } from "@/domain/satb/model/session";
import {
  computeNoteRects,
  isVoiceNoteLocked,
  noteMidi,
} from "@/features/satb/roll/layout";
import {
  HEADER_HEIGHT,
  PIANO_WIDTH,
  ROW_HEIGHT,
  midiToY,
} from "@/features/satb/roll/viewport";

function note(
  id: string,
  startTick: number,
  midi: number,
  durationTicks = PPQ,
) {
  return {
    id,
    startTick,
    durationTicks,
    pitch: spellMidi(midi),
    velocity: 90,
    locked: false,
    spellingSource: "manual" as const,
  };
}

describe("卷帘布局", () => {
  it("MIDI 与书写音高一致", () => {
    expect(noteMidi(note("n", 0, 60))).toBe(60);
    expect(noteMidi(note("n2", 0, 61))).toBe(61);
  });

  it("把 tick 与音高换算成矩形，并按声部归属", () => {
    const session = createEmptySession();
    getVoiceTrack(session, "soprano")!.notes = [note("n1", PPQ, 72)];
    const layouts = computeNoteRects(session, 90);
    expect(layouts).toHaveLength(1);
    const layout = layouts[0];
    expect(layout.track.id).toBe("soprano");
    expect(layout.rect.x).toBe(PIANO_WIDTH + 90);
    expect(layout.rect.y).toBeLessThan(midiToY(72));
    expect(layout.rect.y + layout.rect.height).toBeGreaterThan(
      midiToY(72) - ROW_HEIGHT,
    );
    expect(layout.rect.width).toBeCloseTo(88);
  });

  it("锁定区间覆盖的音符被标记，区间外不受影响", () => {
    const session = createEmptySession();
    const soprano = getVoiceTrack(session, "soprano")!;
    const locked = note("locked", 0, 72);
    const free = note("free", PPQ * 4, 74);
    soprano.notes = [locked, free];
    session.editableRanges = [
      {
        id: "r1",
        voiceIds: ["soprano"],
        fromTick: 0,
        toTick: PPQ * 2,
        editable: false,
      },
    ];
    expect(isVoiceNoteLocked(session, "soprano", locked)).toBe(true);
    expect(isVoiceNoteLocked(session, "soprano", free)).toBe(false);
    expect(isVoiceNoteLocked(session, "alto", locked)).toBe(false);
  });

  it("画布头部高度与行高匹配钢琴键条", () => {
    const session = createEmptySession();
    getVoiceTrack(session, "bass")!.notes = [note("b", 0, 36)];
    const layout = computeNoteRects(session, 90)[0];
    expect(layout.rect.y + layout.rect.height).toBeLessThanOrEqual(midiToY(36));
    expect(HEADER_HEIGHT).toBeGreaterThan(0);
  });
});
