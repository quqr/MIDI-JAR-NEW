import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import { createEmptySession, getVoiceTrack } from "@/domain/satb/model/session";
import { applyCommand, type SessionCommand } from "@/domain/satb/editing";

function note(id: string, startTick: number) {
  return {
    id,
    startTick,
    durationTicks: PPQ,
    pitch: spellMidi(60),
    velocity: 88,
    locked: false,
    spellingSource: "manual" as const,
  };
}

describe("命令分发", () => {
  it("音符增改删走同一入口，并保持源会话不变", () => {
    const session = createEmptySession();
    const added = applyCommand(session, {
      type: "note.add",
      trackId: "soprano",
      note: note("n1", 0),
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    const updated = applyCommand(added.session, {
      type: "note.update",
      trackId: "soprano",
      noteId: "n1",
      patch: { velocity: 100 },
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(getVoiceTrack(updated.session, "soprano")?.notes[0].velocity).toBe(
      100,
    );

    const deleted = applyCommand(updated.session, {
      type: "note.delete",
      noteIds: ["n1"],
    });
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(getVoiceTrack(deleted.session, "soprano")?.notes).toEqual([]);
    expect(getVoiceTrack(session, "soprano")?.notes).toEqual([]);
  });

  it("额外声部、时间轴与诊断忽略命令返回新会话", () => {
    const session = createEmptySession();
    const commands: SessionCommand[] = [
      { type: "track.addAuxiliary", options: { name: "Flute", program: 73 } },
      { type: "timeline.tempo", tick: 0, bpm: 108 },
      { type: "timeline.length", lengthTicks: PPQ * 16 },
      { type: "diagnostic.ignore", diagnosticId: "diag-1", ignored: true },
      { type: "range.strictTexture", strict: false },
    ];
    let current = session;
    for (const command of commands) {
      const result = applyCommand(current, command);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      current = result.session;
    }
    expect(current.tracks).toHaveLength(5);
    expect(current.tempoEvents[0].bpm).toBe(108);
    expect(current.lengthTicks).toBe(PPQ * 16);
    expect(current.ignoredDiagnosticIds).toEqual(["diag-1"]);
    expect(current.voiceSettings.strictFourPartTexture).toBe(false);
  });

  it("非法命令返回原会话与稳定错误码", () => {
    const session = createEmptySession();
    const result = applyCommand(session, {
      type: "note.add",
      trackId: "missing-track",
      note: note("x", 0),
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("not-found");
    expect(result.session).toBe(session);
  });
});
