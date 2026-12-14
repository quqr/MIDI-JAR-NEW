import { describe, expect, it } from "vitest";
import { importSatbV3 } from "@/domain/satb/import/satbV3";
import { getVoiceTrack } from "@/domain/satb/model/session";
import { isValidSession } from "@/domain/satb/model/validate";

function v3Fixture() {
  const track = (id: string, notes: unknown[] = []) => ({
    id,
    name: id,
    shortName: id[0].toUpperCase(),
    notes,
    visible: true,
    muted: false,
    solo: false,
    locked: false,
    volume: 0.85,
    pan: 0,
    program: 0,
  });
  return {
    schemaVersion: 3,
    id: "legacy",
    title: "旧练习",
    author: "",
    notes: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ppq: 960,
    lengthTicks: 3840,
    tempoEvents: [{ id: "tempo-1", tick: 0, bpm: 90 }],
    meterEvents: [{ id: "meter-1", tick: 0, numerator: 4, denominator: 4 }],
    keyEvents: [
      { id: "key-1", tick: 0, tonic: { step: "G", alter: 0 }, mode: "major" },
    ],
    structure: {
      phraseBoundaries: [
        { id: "b1", tick: 1920, source: "manual", confidence: "certain" },
      ],
    },
    diagnosticPreferences: { ignoredDiagnosticIds: ["diag-1"] },
    satbTracks: [
      track("soprano", [
        {
          id: "n1",
          startTick: 0,
          durationTicks: 960,
          pitch: { step: "G", alter: 0, octave: 4 },
          velocity: 90,
          locked: false,
          spellingSource: "manual",
        },
      ]),
      track("alto"),
      track("tenor"),
      track("bass"),
    ],
    auxiliaryTracks: [
      {
        ...track("aux-1"),
        kind: "auxiliary",
        role: "reference",
        color: "#112233",
        participatesInHarmony: false,
        monophonic: false,
      },
    ],
    chordTrack: {
      visible: true,
      locked: false,
      displayMode: "functional",
      regions: [],
      cadenceAnnotations: [
        {
          id: "cadence-1",
          phraseId: "phrase-1",
          fromTick: 0,
          toTick: 1920,
          kind: "full",
          source: "manual",
          confidence: "certain",
          locked: false,
        },
      ],
    },
    loop: { enabled: false, startTick: 0, endTick: 3840 },
    ruleProfile: {
      profileVersion: 2,
      catalogRevision: 3,
      title: "default",
      shared: {
        voiceRanges: { soprano: { minMidi: 62, maxMidi: 80 } },
        strictFourPartTexture: false,
      },
      builtin: {},
      external: [],
    },
    exercise: { instructions: "", editableRanges: [] },
    audio: { masterVolume: 1, soundFont: { kind: "default", name: "default" } },
  };
}

describe(".satb v3 导入", () => {
  it("转换四声部、额外声部、时间轴与调性，并保留诊断忽略列表", () => {
    const result = importSatbV3(v3Fixture());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { session, warnings } = result;

    expect(session.title).toBe("旧练习");
    expect(session.lengthTicks).toBe(3840);
    expect(session.tracks).toHaveLength(5);
    expect(getVoiceTrack(session, "soprano")?.notes).toHaveLength(1);
    expect(session.keyEvents[0]).toMatchObject({
      tonic: { step: "G", alter: 0 },
      mode: "major",
    });
    expect(session.phraseBoundaries[0].tick).toBe(1920);
    expect(session.ignoredDiagnosticIds).toEqual(["diag-1"]);
    expect(session.voiceSettings.voiceRanges.soprano).toEqual({
      minMidi: 62,
      maxMidi: 80,
    });
    expect(session.voiceSettings.strictFourPartTexture).toBe(false);
    expect(session.tracks[4]).toMatchObject({
      kind: "auxiliary",
      role: "reference",
      color: "#112233",
    });

    const paths = warnings.map((warning) => warning.path);
    expect(paths).toContain("audio");
    expect(paths).toContain("ruleProfile.catalogRevision");
    // 终止式标注已建模，导入时应保留而不是告警丢弃。
    expect(paths).not.toContain("chordTrack.cadenceAnnotations");
    expect(session.chordTrack.cadenceAnnotations).toHaveLength(1);
    expect(session.chordTrack.cadenceAnnotations[0]).toMatchObject({
      id: "cadence-1",
      kind: "full",
      source: "manual",
      fromTick: 0,
      toTick: 1920,
    });
    expect(isValidSession(session)).toBe(true);
  });

  it("拒绝非 v3 数据并给出 schema 告警", () => {
    const legacy = { ...v3Fixture(), schemaVersion: 2 };
    const result = importSatbV3(legacy);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe("schema-mismatch");
    expect(result.error.path).toBe("schemaVersion");
  });

  it("缺声部时补空轨并记告警，缺失的锚点事件补默认值", () => {
    const fixture = v3Fixture();
    fixture.satbTracks = fixture.satbTracks.slice(0, 2);
    fixture.tempoEvents = [];
    fixture.keyEvents = [];
    const result = importSatbV3(fixture);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.warnings.filter((warning) => warning.code === "missing-track"),
    ).toHaveLength(2);
    expect(result.session.tempoEvents[0].tick).toBe(0);
    expect(result.session.tempoEvents[0].bpm).toBe(72);
    expect(result.session.keyEvents[0].tonic).toEqual({ step: "C", alter: 0 });
    expect(isValidSession(result.session)).toBe(true);
  });
});
