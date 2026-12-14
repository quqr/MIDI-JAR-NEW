import { describe, expect, it } from "vitest";
import { Midi } from "@tonejs/midi";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import { createEmptySession, getVoiceTrack } from "@/domain/satb/model/session";
import { sessionToMidi, midiToSession } from "@/features/satb/session/midi";

function sessionWithVoices() {
  const session = createEmptySession({ title: "导出测试", bpm: 96 });
  const put = (
    voice: "soprano" | "alto" | "tenor" | "bass",
    midi: number,
    start: number,
  ) => {
    getVoiceTrack(session, voice)!.notes = [
      {
        id: `${voice}-1`,
        startTick: start,
        durationTicks: PPQ,
        pitch: spellMidi(midi),
        velocity: 96,
        locked: false,
        spellingSource: "manual",
      },
    ];
  };
  put("soprano", 72, 0);
  put("alto", 67, 0);
  put("tenor", 60, PPQ);
  put("bass", 48, 0);
  return session;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

describe("MIDI 导出", () => {
  it("导出四条声部轨并保留音高与速度", () => {
    const bytes = sessionToMidi(sessionWithVoices());
    const parsed = new Midi(toArrayBuffer(bytes));
    expect(parsed.tracks).toHaveLength(4);
    expect(parsed.tracks.map((track) => track.name)).toEqual([
      "soprano",
      "alto",
      "tenor",
      "bass",
    ]);
    const soprano = parsed.tracks[0];
    expect(soprano.notes[0].midi).toBe(72);
    expect(parsed.header.tempos[0].bpm).toBe(96);
  });

  it("额外声部也会写入独立轨道", () => {
    const session = sessionWithVoices();
    session.tracks.push({
      id: "aux-1",
      kind: "auxiliary",
      role: "reference",
      participatesInHarmony: false,
      monophonic: false,
      name: "Flute",
      shortName: "Flut",
      notes: [
        {
          id: "aux-note",
          startTick: 0,
          durationTicks: PPQ * 2,
          pitch: spellMidi(84),
          velocity: 80,
          locked: false,
          spellingSource: "manual",
        },
      ],
      visible: true,
      muted: false,
      solo: false,
      locked: false,
      volume: 0.85,
      pan: 0,
      program: 73,
      showInScorePreview: false,
    });
    const parsed = new Midi(toArrayBuffer(sessionToMidi(session)));
    expect(parsed.tracks).toHaveLength(5);
    expect(parsed.tracks[4].name).toBe("Flute");
  });
});

describe("MIDI 导入", () => {
  it("按平均音高分配 S/A/T/B，并保留速度与拍号", () => {
    const session = sessionWithVoices();
    const bytes = sessionToMidi(session);
    const { session: imported, warnings } = midiToSession(toArrayBuffer(bytes));

    expect(warnings).toEqual([]);
    expect(getVoiceTrack(imported, "soprano")!.notes[0].pitch).toMatchObject({
      step: "C",
      octave: 5,
    });
    expect(getVoiceTrack(imported, "bass")!.notes[0].pitch).toMatchObject({
      step: "C",
      octave: 3,
    });
    expect(imported.tempoEvents[0].bpm).toBe(96);
    expect(imported.meterEvents[0]).toMatchObject({
      numerator: 4,
      denominator: 4,
    });
    expect(imported.lengthTicks).toBeGreaterThanOrEqual(PPQ * 4);
  });

  it("少于四条轨道时其余声部为空，不抛错", () => {
    const midi = new Midi();
    const track = midi.addTrack();
    track.addNote({ midi: 60, ticks: 0, durationTicks: 480, velocity: 0.8 });
    const { session, warnings } = midiToSession(toArrayBuffer(midi.toArray()));
    expect(warnings).toEqual([]);
    expect(getVoiceTrack(session, "soprano")!.notes).toHaveLength(1);
    expect(getVoiceTrack(session, "bass")!.notes).toHaveLength(0);
  });
});
