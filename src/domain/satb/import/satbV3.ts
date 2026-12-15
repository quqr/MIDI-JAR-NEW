import {
  CADENCE_COMPLETIONS,
  CADENCE_FORMS,
  CADENCE_KINDS,
  type CadenceAnnotation,
  type CadenceCompletion,
  type CadenceForm,
  type CadenceKind,
} from "../model/cadence";
import type { ChordIdentity, HarmonySemantics } from "../model/chord";
import {
  METER_DENOMINATORS,
  SATB_PPQ,
  SATB_SESSION_SCHEMA,
  type MeterDenominator,
} from "../model/constants";
import { createId, isVoiceId, VOICE_ORDER, type VoiceId } from "../model/ids";
import type { KeyEvent, MeterEvent, TempoEvent } from "../model/events";
import {
  defaultVoiceRanges,
  type AuxiliaryTrack,
  type ChordRegion,
  type EditableRange,
  type NoteEvent,
  type PhraseBoundary,
  type SatbSession,
  type Track,
  type VoiceTrack,
} from "../model/session";
import type { SpelledPitch } from "../model/pitch";

/**
 * `.satb` v3 导入适配器。
 *
 * 只做「读」：源工程里目标应用无法兑现的字段（SoundFont 路径、外置规则引用、
 * 目录修订号、MIDI 导入来源）会被丢弃并记录告警，不会静默消失；终止式标注已建模，会保留。
 * 目标侧不承诺回写 `.satb`（见 ADR 0030）。
 */

export const SATB_V3_SCHEMA_VERSION = 3;

export type ImportWarningCode =
  | "unsupported-field"
  | "invalid-event"
  | "missing-track"
  | "dropped-note"
  | "schema-mismatch";

export interface ImportWarning {
  code: ImportWarningCode;
  path: string;
}

export type SatbV3ImportResult =
  | { ok: true; session: SatbSession; warnings: ImportWarning[] }
  | { ok: false; error: ImportWarning; warnings: ImportWarning[] };

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function parsePitch(value: unknown): SpelledPitch | undefined {
  if (!isObject(value)) return undefined;
  const step = value.step;
  const alter = value.alter;
  const octave = value.octave;
  if (typeof step !== "string" || !"CDEFGAB".includes(step)) return undefined;
  if (typeof alter !== "number" || typeof octave !== "number") return undefined;
  return {
    step: step as SpelledPitch["step"],
    alter: alter as SpelledPitch["alter"],
    octave,
  };
}

function parsePitchClass(value: unknown) {
  if (!isObject(value)) return { step: "C" as const, alter: 0 as const };
  const step =
    typeof value.step === "string" && "CDEFGAB".includes(value.step)
      ? (value.step as SpelledPitch["step"])
      : ("C" as const);
  const alter = typeof value.alter === "number" ? value.alter : 0;
  return { step, alter: alter as SpelledPitch["alter"] };
}

function parseNotes(
  raw: unknown,
  trackId: string,
  warnings: ImportWarning[],
): NoteEvent[] {
  const notes: NoteEvent[] = [];
  asArray(raw).forEach((entry, index) => {
    if (!isObject(entry)) {
      warnings.push({
        code: "dropped-note",
        path: `tracks.${trackId}.notes[${index}]`,
      });
      return;
    }
    const pitch = parsePitch(entry.pitch);
    if (!pitch) {
      warnings.push({
        code: "dropped-note",
        path: `tracks.${trackId}.notes[${index}]`,
      });
      return;
    }
    if (entry.importOrigin !== undefined) {
      warnings.push({
        code: "unsupported-field",
        path: `tracks.${trackId}.notes[${index}].importOrigin`,
      });
    }
    const note: NoteEvent = {
      id: asString(entry.id, createId("note")),
      startTick: asNumber(entry.startTick, 0),
      durationTicks: asNumber(entry.durationTicks, SATB_PPQ),
      pitch,
      velocity: asNumber(entry.velocity, 88),
      locked: asBoolean(entry.locked),
      spellingSource:
        entry.spellingSource === "migrated" ||
        entry.spellingSource === "midi-inferred"
          ? entry.spellingSource
          : "manual",
    };
    if (typeof entry.nonChordToneRole === "string") {
      note.nonChordToneRole =
        entry.nonChordToneRole as NoteEvent["nonChordToneRole"];
    }
    notes.push(note);
  });
  return notes.sort((a, b) => a.startTick - b.startTick);
}

function parseVoiceTrack(
  raw: Json,
  voice: VoiceId,
  warnings: ImportWarning[],
): VoiceTrack {
  return {
    id: voice,
    kind: "voice",
    voice,
    name: asString(raw.name, voice),
    shortName: (["S", "A", "T", "B"] as const).includes(raw.shortName as never)
      ? (raw.shortName as VoiceTrack["shortName"])
      : (voice[0].toUpperCase() as VoiceTrack["shortName"]),
    participatesInHarmony: true,
    monophonic: true,
    notes: parseNotes(raw.notes, voice, warnings),
    visible: asBoolean(raw.visible, true),
    muted: asBoolean(raw.muted),
    solo: asBoolean(raw.solo),
    locked: asBoolean(raw.locked),
    volume: asNumber(raw.volume, 0.85),
    pan: asNumber(raw.pan, 0),
    program: asNumber(raw.program, 0),
  };
}

function parseAuxiliaryTrack(
  raw: Json,
  warnings: ImportWarning[],
): AuxiliaryTrack {
  const id = asString(raw.id, createId("aux"));
  return {
    id,
    kind: "auxiliary",
    role:
      raw.role === "midi-import" || raw.role === "reference"
        ? raw.role
        : "other",
    participatesInHarmony: false,
    monophonic: false,
    name: asString(raw.name, id),
    shortName: asString(raw.shortName, id.slice(0, 4)),
    color: typeof raw.color === "string" ? raw.color : undefined,
    showInScorePreview: asBoolean(raw.showInScorePreview),
    notes: parseNotes(raw.notes, id, warnings),
    visible: asBoolean(raw.visible, true),
    muted: asBoolean(raw.muted),
    solo: asBoolean(raw.solo),
    locked: asBoolean(raw.locked),
    volume: asNumber(raw.volume, 0.85),
    pan: asNumber(raw.pan, 0),
    program: asNumber(raw.program, 0),
  };
}

function parseEvents<T extends { id: string; tick: number }>(
  raw: unknown,
  path: string,
  build: (entry: Json) => T | undefined,
  warnings: ImportWarning[],
): T[] {
  const events: T[] = [];
  asArray(raw).forEach((entry, index) => {
    if (!isObject(entry)) {
      warnings.push({ code: "invalid-event", path: `${path}[${index}]` });
      return;
    }
    const event = build(entry);
    if (!event) {
      warnings.push({ code: "invalid-event", path: `${path}[${index}]` });
      return;
    }
    events.push(event);
  });
  return events.sort((a, b) => a.tick - b.tick);
}

function parseChordRegions(
  raw: unknown,
  warnings: ImportWarning[],
): ChordRegion[] {
  const regions: ChordRegion[] = [];
  asArray(raw).forEach((entry, index) => {
    const path = `chordTrack.regions[${index}]`;
    if (!isObject(entry) || !isObject(entry.identity)) {
      warnings.push({ code: "invalid-event", path });
      return;
    }
    const identity = entry.identity as unknown as ChordIdentity;
    const region: ChordRegion = {
      id: asString(entry.id, createId("chord")),
      startTick: asNumber(entry.startTick, 0),
      durationTicks: asNumber(entry.durationTicks, SATB_PPQ),
      identity,
      locked: asBoolean(entry.locked),
    };
    if (isObject(entry.semantics)) {
      region.semantics = entry.semantics as unknown as HarmonySemantics;
    }
    regions.push(region);
  });
  return regions.sort((a, b) => a.startTick - b.startTick);
}

function parseCadenceAnnotations(
  raw: unknown,
  warnings: ImportWarning[],
): CadenceAnnotation[] {
  const annotations: CadenceAnnotation[] = [];
  asArray(raw).forEach((entry, index) => {
    const path = `chordTrack.cadenceAnnotations[${index}]`;
    if (!isObject(entry)) {
      warnings.push({ code: "invalid-event", path });
      return;
    }
    const kind = entry.kind;
    if (!CADENCE_KINDS.includes(kind as CadenceKind)) {
      warnings.push({ code: "invalid-event", path });
      return;
    }
    const annotation: CadenceAnnotation = {
      id: asString(entry.id, createId("cadence")),
      phraseId: asString(entry.phraseId, ""),
      fromTick: asNumber(entry.fromTick, 0),
      toTick: asNumber(entry.toTick, 0),
      kind: kind as CadenceKind,
      source:
        entry.source === "accepted-candidate" ? "accepted-candidate" : "manual",
      confidence: entry.confidence === "probable" ? "probable" : "certain",
      locked: asBoolean(entry.locked),
    };
    if (CADENCE_FORMS.includes(entry.form as CadenceForm))
      annotation.form = entry.form as CadenceForm;
    if (CADENCE_COMPLETIONS.includes(entry.completion as CadenceCompletion))
      annotation.completion = entry.completion as CadenceCompletion;
    if (typeof entry.observedLandingTick === "number")
      annotation.observedLandingTick = entry.observedLandingTick;
    if (asBoolean(entry.stale)) annotation.stale = true;
    annotations.push(annotation);
  });
  return annotations.sort((a, b) => a.fromTick - b.fromTick);
}

function parsePhraseBoundaries(raw: unknown): PhraseBoundary[] {
  return asArray(raw)
    .filter(isObject)
    .map((entry) => {
      const boundary: PhraseBoundary = {
        id: asString(entry.id, createId("phrase-boundary")),
        tick: asNumber(entry.tick, 0),
        source: entry.source === "inferred" ? "inferred" : "manual",
        confidence:
          entry.confidence === "probable" || entry.confidence === "ambiguous"
            ? entry.confidence
            : "certain",
      };
      if (asBoolean(entry.locked)) boundary.locked = true;
      if (typeof entry.inferenceFingerprint === "string")
        boundary.inferenceFingerprint = entry.inferenceFingerprint;
      if (asBoolean(entry.stale)) boundary.stale = true;
      return boundary;
    })
    .sort((a, b) => a.tick - b.tick);
}

function parseEditableRanges(raw: unknown): EditableRange[] {
  return asArray(raw)
    .filter(isObject)
    .map((entry) => ({
      id: asString(entry.id, createId("range")),
      voiceIds: asArray(entry.voiceIds).filter(isVoiceId),
      fromTick: asNumber(entry.fromTick, 0),
      toTick: asNumber(entry.toTick, 0),
      editable: asBoolean(entry.editable, false),
    }))
    .filter((range) => range.voiceIds.length > 0);
}

export function importSatbV3(input: unknown): SatbV3ImportResult {
  const warnings: ImportWarning[] = [];
  if (!isObject(input)) {
    return {
      ok: false,
      warnings,
      error: { code: "schema-mismatch", path: "root" },
    };
  }
  if (asNumber(input.schemaVersion, -1) !== SATB_V3_SCHEMA_VERSION) {
    return {
      ok: false,
      warnings,
      error: { code: "schema-mismatch", path: "schemaVersion" },
    };
  }

  for (const path of [
    "audio",
    "ruleProfile.external",
    "ruleProfile.catalogRevision",
    "diagnosticPreferences",
  ]) {
    const present = path.split(".").reduce<unknown>((value, key) => {
      return isObject(value) ? value[key] : undefined;
    }, input);
    if (
      present !== undefined &&
      !(Array.isArray(present) && present.length === 0)
    ) {
      warnings.push({ code: "unsupported-field", path });
    }
  }

  const rawSatb = asArray(input.satbTracks).filter(isObject);
  const tracks: Track[] = VOICE_ORDER.map((voice) => {
    const found = rawSatb.find((track) => track.id === voice);
    if (!found)
      warnings.push({ code: "missing-track", path: `tracks.${voice}` });
    return parseVoiceTrack(found ?? {}, voice, warnings);
  });
  for (const track of asArray(input.auxiliaryTracks).filter(isObject)) {
    tracks.push(parseAuxiliaryTrack(track, warnings));
  }

  const rawTempo = parseEvents<TempoEvent>(
    input.tempoEvents,
    "tempoEvents",
    (entry) => ({
      id: asString(entry.id, createId("tempo")),
      tick: asNumber(entry.tick, 0),
      bpm: asNumber(entry.bpm, 72),
    }),
    warnings,
  );
  const rawMeter = parseEvents<MeterEvent>(
    input.meterEvents,
    "meterEvents",
    (entry) => {
      const denominator = asNumber(entry.denominator, 4);
      if (!(METER_DENOMINATORS as readonly number[]).includes(denominator))
        return undefined;
      return {
        id: asString(entry.id, createId("meter")),
        tick: asNumber(entry.tick, 0),
        numerator: asNumber(entry.numerator, 4),
        denominator: denominator as MeterDenominator,
      };
    },
    warnings,
  );
  const rawKey = parseEvents<KeyEvent>(
    input.keyEvents,
    "keyEvents",
    (entry) => ({
      id: asString(entry.id, createId("key")),
      tick: asNumber(entry.tick, 0),
      tonic: parsePitchClass(entry.tonic),
      mode: entry.mode === "minor" ? "minor" : "major",
    }),
    warnings,
  );

  const ensureAnchor = <T extends { tick: number }>(
    events: T[],
    fallback: T,
  ) => {
    if (events.length === 0 || events[0].tick !== 0)
      return [fallback, ...events];
    return events;
  };

  const lengthTicks = Math.max(
    1,
    Math.round(asNumber(input.lengthTicks, SATB_PPQ * 16)),
  );
  const now = new Date().toISOString();
  const ruleProfile = isObject(input.ruleProfile) ? input.ruleProfile : {};
  const shared = isObject(ruleProfile.shared) ? ruleProfile.shared : {};
  const voiceRanges = defaultVoiceRanges();
  if (isObject(shared.voiceRanges)) {
    for (const voice of VOICE_ORDER) {
      const range = shared.voiceRanges[voice];
      if (isObject(range)) {
        voiceRanges[voice] = {
          minMidi: asNumber(range.minMidi, voiceRanges[voice].minMidi),
          maxMidi: asNumber(range.maxMidi, voiceRanges[voice].maxMidi),
        };
      }
    }
  }

  const loop = isObject(input.loop) ? input.loop : {};
  const session: SatbSession = {
    schema: SATB_SESSION_SCHEMA,
    id: createId("session"),
    title: asString(input.title, "SATB"),
    createdAt: asString(input.createdAt, now),
    updatedAt: now,
    lengthTicks,
    tempoEvents: ensureAnchor(rawTempo, {
      id: createId("tempo"),
      tick: 0,
      bpm: 72,
    }),
    meterEvents: ensureAnchor(rawMeter, {
      id: createId("meter"),
      tick: 0,
      numerator: 4,
      denominator: 4,
    }),
    keyEvents: ensureAnchor(rawKey, {
      id: createId("key"),
      tick: 0,
      tonic: { step: "C", alter: 0 },
      mode: "major",
    }),
    tracks,
    chordTrack: {
      visible: isObject(input.chordTrack)
        ? asBoolean(input.chordTrack.visible, true)
        : true,
      locked: isObject(input.chordTrack)
        ? asBoolean(input.chordTrack.locked)
        : false,
      displayMode: "functional",
      regions: isObject(input.chordTrack)
        ? parseChordRegions(input.chordTrack.regions, warnings)
        : [],
      cadenceAnnotations: isObject(input.chordTrack)
        ? parseCadenceAnnotations(input.chordTrack.cadenceAnnotations, warnings)
        : [],
    },
    phraseBoundaries: isObject(input.structure)
      ? parsePhraseBoundaries(input.structure.phraseBoundaries)
      : [],
    loop: {
      enabled: asBoolean(loop.enabled),
      startTick: asNumber(loop.startTick, 0),
      endTick: asNumber(loop.endTick, lengthTicks),
    },
    editableRanges: isObject(input.exercise)
      ? parseEditableRanges(input.exercise.editableRanges)
      : [],
    ignoredDiagnosticIds: isObject(input.diagnosticPreferences)
      ? asArray(input.diagnosticPreferences.ignoredDiagnosticIds).filter(
          (id): id is string => typeof id === "string",
        )
      : [],
    voiceSettings: {
      voiceRanges,
      strictFourPartTexture: asBoolean(shared.strictFourPartTexture, true),
    },
  };

  return { ok: true, session, warnings };
}
