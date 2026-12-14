import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import {
  createEmptySession,
  getTrack,
  getVoiceTrack,
  type AuxiliaryTrack,
  type NoteEvent,
  type SatbSession,
} from "@/domain/satb/model/session";
import { isValidSession } from "@/domain/satb/model/validate";
import {
  addAuxiliaryTrack,
  addChordRegion,
  addNote,
  addPhraseBoundary,
  deleteAuxiliaryTrack,
  deleteNotes,
  deletePhraseBoundary,
  setSessionLength,
  setTempo,
  splitNote,
  transformNotes,
  updateChordRegion,
  updateNote,
  updateTrack,
  type EditResult,
} from "@/domain/satb/editing";
import {
  chordIdentityInversion,
  resolveChordIdentity,
  semanticsFromChordDraft,
  type ChordDraft,
} from "@/domain/satb/model/chord";

function note(id: string, startTick: number, midi = 60): NoteEvent {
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

function failCode(result: EditResult) {
  return result.ok ? "ok" : result.error.code;
}

function voiceNotes(
  session: SatbSession,
  voice: "soprano" | "alto" | "tenor" | "bass",
) {
  return getVoiceTrack(session, voice)?.notes ?? [];
}

function auxTracks(session: SatbSession): AuxiliaryTrack[] {
  return session.tracks.filter(
    (track): track is AuxiliaryTrack => track.kind === "auxiliary",
  );
}

describe("练习锁定约束", () => {
  it("阻止在锁定区间新增音符，并返回原会话", () => {
    const session = createEmptySession();
    session.editableRanges = [
      {
        id: "range-1",
        voiceIds: ["soprano"],
        fromTick: 0,
        toTick: PPQ * 2,
        editable: false,
      },
    ];

    const result = addNote(session, "soprano", note("note-1", PPQ));
    expect(result.ok).toBe(false);
    expect(result.session).toBe(session);
    expect(failCode(result)).toBe("locked");
  });

  it("阻止音符移入锁定区间，也阻止删除区间内的给定音符", () => {
    const session = createEmptySession();
    session.editableRanges = [
      {
        id: "range-1",
        voiceIds: ["bass"],
        fromTick: 0,
        toTick: PPQ * 2,
        editable: false,
      },
    ];
    const bass = getVoiceTrack(session, "bass");
    bass!.notes = [note("given", 0), note("answer", PPQ * 3)];

    expect(
      failCode(updateNote(session, "bass", "answer", { startTick: PPQ })),
    ).toBe("locked");
    expect(failCode(deleteNotes(session, new Set(["given"])))).toBe(
      "empty-selection",
    );
    expect(voiceNotes(session, "bass")).toHaveLength(2);
  });
});

describe("音符数值边界", () => {
  it("拒绝越界音高与非有限时值", () => {
    const session = createEmptySession();
    expect(
      failCode(
        addNote(session, "soprano", {
          ...note("high", 0),
          pitch: { step: "C", alter: 0, octave: 10 },
        }),
      ),
    ).toBe("invalid-params");
    expect(
      failCode(
        addNote(session, "soprano", {
          ...note("nan", 0),
          durationTicks: Number.NaN,
        }),
      ),
    ).toBe("invalid-params");
  });

  it("拒绝属性编辑产生非法力度", () => {
    const session = createEmptySession();
    getVoiceTrack(session, "soprano")!.notes = [note("existing", 0)];
    expect(
      failCode(updateNote(session, "soprano", "existing", { velocity: 0 })),
    ).toBe("invalid-params");
  });

  it("SATB 声部不允许任何时间重叠", () => {
    const session = createEmptySession();
    getVoiceTrack(session, "soprano")!.notes = [note("original", 0)];
    expect(
      failCode(addNote(session, "soprano", note("third", PPQ / 2, 64))),
    ).toBe("overlap");
  });
});

describe("额外声部轨道命令", () => {
  it("分配唯一 ID、递增默认名称与默认控件值", () => {
    const original = createEmptySession();
    let session = original;
    for (let index = 0; index < 3; index += 1) {
      const result = addAuxiliaryTrack(session);
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      session = result.session;
      expect(result.trackId).toMatch(/^aux-/);
      expect(getTrack(session, result.trackId)).toMatchObject({
        name: `Track ${index + 1}`,
        kind: "auxiliary",
        role: "other",
        participatesInHarmony: false,
        monophonic: false,
        visible: true,
        muted: false,
        solo: false,
        locked: false,
        volume: 0.85,
        pan: 0,
        program: 0,
        showInScorePreview: false,
      });
    }
    expect(auxTracks(original)).toEqual([]);
    expect(isValidSession(session)).toBe(true);
  });

  it("保留合法自定义设置并在重命名时同步短名", () => {
    const session = createEmptySession();
    const custom = addAuxiliaryTrack(session, {
      name: " 参考声部 ",
      shortName: "  Ref.1  ",
      color: "#A1B2C3",
      role: "reference",
      program: 127,
      showInScorePreview: true,
    });
    expect(custom.ok).toBe(true);
    if (!custom.ok) return;
    expect(auxTracks(custom.session)[0]).toMatchObject({
      name: "参考声部",
      shortName: "Ref.",
      color: "#A1B2C3",
      role: "reference",
      program: 127,
      showInScorePreview: true,
    });

    const renamed = updateTrack(custom.session, custom.trackId, {
      name: "  钢琴伴奏 ",
      volume: 1,
      pan: 1,
      program: 12,
      locked: true,
    });
    expect(renamed.ok).toBe(true);
    if (!renamed.ok) return;
    expect(auxTracks(renamed.session)[0]).toMatchObject({
      name: "钢琴伴奏",
      shortName: "钢琴伴奏",
      volume: 1,
      pan: 1,
      program: 12,
      locked: true,
    });
    expect(isValidSession(renamed.session)).toBe(true);
  });

  it.each([
    [{ name: " \t" }, "invalid-params"],
    [{ shortName: " " }, "invalid-params"],
    [{ color: "#f00" }, "invalid-params"],
    [{ program: 128 }, "invalid-params"],
    [{ role: "invalid" }, "invalid-params"],
  ])("新增额外声部时拒绝无效选项 %j", (options, code) => {
    const session = createEmptySession();
    const result = addAuxiliaryTrack(session, options as never);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe(code);
    expect(result.session).toBe(session);
  });

  it("SATB 主声部只允许修改通用控件字段", () => {
    const session = createEmptySession();
    const patch = {
      visible: false,
      muted: true,
      solo: true,
      locked: false,
      volume: 0,
      pan: -1,
      program: 127,
    };
    const updated = updateTrack(session, "soprano", patch);
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(getVoiceTrack(updated.session, "soprano")).toMatchObject(patch);
    expect(getVoiceTrack(session, "soprano")!.visible).toBe(true);
    expect(isValidSession(updated.session)).toBe(true);

    for (const fixed of [
      { name: "女声" },
      { shortName: "So" },
      { color: "#123456" },
      { showInScorePreview: false },
    ]) {
      const rejected = updateTrack(session, "soprano", {
        ...fixed,
        muted: true,
      });
      expect(failCode(rejected)).toBe("immutable-track");
    }
  });

  it("删除额外声部，保护主声部与锁定声部", () => {
    const session = createEmptySession();
    const added = addAuxiliaryTrack(session);
    if (!added.ok) throw new Error("fixture failed");
    const withNotes = updateTrack(added.session, added.trackId, {
      locked: false,
    });
    if (!withNotes.ok) throw new Error("fixture failed");
    expect(failCode(deleteAuxiliaryTrack(withNotes.session, "soprano"))).toBe(
      "immutable-track",
    );
    expect(failCode(deleteAuxiliaryTrack(withNotes.session, "missing"))).toBe(
      "not-found",
    );
    expect(
      failCode(updateTrack(withNotes.session, "missing", { muted: true })),
    ).toBe("not-found");

    const locked = updateTrack(withNotes.session, added.trackId, {
      locked: true,
    });
    if (!locked.ok) throw new Error("fixture failed");
    expect(failCode(deleteAuxiliaryTrack(locked.session, added.trackId))).toBe(
      "locked",
    );

    const unlocked = updateTrack(locked.session, added.trackId, {
      locked: false,
    });
    if (!unlocked.ok) throw new Error("fixture failed");
    const deleted = deleteAuxiliaryTrack(unlocked.session, added.trackId);
    expect(deleted.ok).toBe(true);
    if (!deleted.ok) return;
    expect(auxTracks(deleted.session)).toEqual([]);
    expect(
      deleted.session.tracks.filter((track) => track.kind === "voice"),
    ).toHaveLength(4);
  });
});

describe("额外声部音符编辑", () => {
  function withAux(notes: NoteEvent[]) {
    const session = createEmptySession();
    const added = addAuxiliaryTrack(session);
    if (!added.ok) throw new Error("fixture failed");
    const track = getTrack(added.session, added.trackId) as AuxiliaryTrack;
    track.notes = notes;
    return { session: added.session, trackId: added.trackId };
  }

  it("允许异音高重叠，只拒绝完全重叠的相同音符", () => {
    const { session, trackId } = withAux([note("original", 0)]);
    const chord = addNote(session, trackId, note("third", 0, 64));
    expect(chord.ok).toBe(true);
    if (!chord.ok) return;
    const staggered = addNote(
      chord.session,
      trackId,
      note("staggered", PPQ / 2),
    );
    expect(staggered.ok).toBe(true);
    if (!staggered.ok) return;
    const rejected = addNote(staggered.session, trackId, {
      ...note("duplicate", 0),
      pitch: { step: "B", alter: 1, octave: 3 },
    });
    expect(rejected.ok).toBe(false);
    if (rejected.ok) return;
    expect(rejected.error.code).toBe("duplicate");
    expect(rejected.session).toBe(staggered.session);
  });

  it("拒绝属性编辑把交错的同音高音符变为完全重叠", () => {
    const { session, trackId } = withAux([
      note("original", 0),
      note("shifted", PPQ / 2),
      { ...note("shorter", 0), durationTicks: PPQ / 2 },
    ]);
    expect(
      failCode(updateNote(session, trackId, "shifted", { startTick: 0 })),
    ).toBe("duplicate");
    expect(
      failCode(updateNote(session, trackId, "shorter", { durationTicks: PPQ })),
    ).toBe("duplicate");
    expect(updateNote(session, trackId, "original", { velocity: 80 }).ok).toBe(
      true,
    );
  });

  it("批量变换原子失败，不修改源会话", () => {
    const { session, trackId } = withAux([
      note("original", 0),
      note("third", 0, 64),
      note("shifted", PPQ / 2),
    ]);
    getVoiceTrack(session, "soprano")!.notes = [note("satb", 0)];
    const before = structuredClone(session);
    const result = transformNotes(
      session,
      new Set(["shifted", "satb"]),
      (item) => ({
        ...item,
        startTick: 0,
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.session).toBe(session);
    expect(session).toEqual(before);
    expect(trackId).toBeTruthy();
  });

  it("切分时拒绝与已有音符完全重叠，否则生成两段", () => {
    const { session, trackId } = withAux([
      note("original", 0),
      { ...note("existing", 0), durationTicks: PPQ / 2 },
    ]);
    expect(failCode(splitNote(session, trackId, "original", PPQ / 2))).toBe(
      "duplicate",
    );

    const clean = createEmptySession();
    const added = addAuxiliaryTrack(clean);
    if (!added.ok) throw new Error("fixture failed");
    const withOne = addNote(added.session, added.trackId, note("solo", 0));
    if (!withOne.ok) throw new Error("fixture failed");
    const split = splitNote(withOne.session, added.trackId, "solo", PPQ / 2);
    expect(split.ok).toBe(true);
    if (!split.ok) return;
    const notes = (getTrack(split.session, added.trackId) as AuxiliaryTrack)
      .notes;
    expect(notes.map((item) => [item.startTick, item.durationTicks])).toEqual([
      [0, PPQ / 2],
      [PPQ / 2, PPQ / 2],
    ]);
  });
});

describe("结构与和弦编辑", () => {
  it("添加、转换与删除人工乐句边界", () => {
    const session = createEmptySession();
    session.phraseBoundaries = [
      {
        id: "inferred-boundary",
        tick: PPQ,
        source: "inferred",
        confidence: "probable",
        inferenceFingerprint: "old-input",
        stale: true,
      },
    ];
    const added = addPhraseBoundary(session, PPQ);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.session.phraseBoundaries).toEqual([
      {
        id: "inferred-boundary",
        tick: PPQ,
        source: "manual",
        confidence: "certain",
      },
    ]);
    expect(addPhraseBoundary(added.session, PPQ).ok).toBe(false);
    const removed = deletePhraseBoundary(added.session, "inferred-boundary");
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.session.phraseBoundaries).toEqual([]);
  });

  it("拒绝重叠和弦与跨越调性变化", () => {
    const session = createEmptySession();
    const draft: ChordDraft = {
      degree: 5,
      degreeAlteration: 0,
      quality: "major",
      inversion: 0,
      source: "manual",
      confidence: "certain",
    };
    const identity = resolveChordIdentity(draft, {
      tonic: { step: "C", alter: 0 },
      mode: "major",
    });
    const first = addChordRegion(session, {
      id: "chord-1",
      startTick: 0,
      durationTicks: PPQ * 2,
      identity,
      semantics: semanticsFromChordDraft(draft),
      locked: false,
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(
      failCode(
        addChordRegion(first.session, {
          id: "chord-2",
          startTick: PPQ,
          durationTicks: PPQ,
          identity,
          locked: false,
        }),
      ),
    ).toBe("overlap");

    const moved = updateChordRegion(first.session, "chord-1", {
      durationTicks: PPQ,
    });
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    expect(
      chordIdentityInversion(moved.session.chordTrack.regions[0].identity),
    ).toBe(0);
    expect(isValidSession(moved.session)).toBe(true);
  });

  it("修改速度并拒绝越界会话长度", () => {
    const session = createEmptySession();
    const retimed = setTempo(session, PPQ * 4, 96);
    expect(retimed.ok).toBe(true);
    if (!retimed.ok) return;
    expect(retimed.session.tempoEvents).toHaveLength(2);
    expect(failCode(setTempo(session, PPQ, 500))).toBe("invalid-params");
    expect(failCode(setTempo(session, session.lengthTicks, 96))).toBe(
      "out-of-range",
    );
    expect(failCode(setSessionLength(session, 0))).toBe("invalid-params");
  });
});
