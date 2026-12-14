import type { CadenceAnnotation } from "./cadence";
import type { ChordIdentity, HarmonySemantics } from "./chord/types";
import {
  METER_DENOMINATORS,
  SATB_PPQ,
  SATB_SESSION_SCHEMA,
  type MeterDenominator,
} from "./constants";
import type { KeyEvent, MeterEvent, TempoEvent } from "./events";
import {
  DEFAULT_VOICE_RANGES,
  VOICE_ORDER,
  VOICE_SHORT_NAMES,
  createId,
  type TrackId,
  type VoiceId,
} from "./ids";
import type { SpelledPitch } from "./pitch";

/**
 * 目标原生会话模型。
 * 与源项目 `ProjectDocument` 的差别（见 ADR 0033 / 计划 §4）：
 * 不含 `audio.soundFont.path`、`ruleProfile.external[]`、`catalogRevision`、`ppq` 字段。
 */

export type NonChordToneRole =
  | "passing"
  | "neighbor"
  | "suspension"
  | "retardation"
  | "appoggiatura"
  | "anticipation"
  | "escape"
  | "pedal"
  | "other";

export type PhraseBoundarySource = "manual" | "inferred";
export type PhraseConfidence = "certain" | "probable" | "ambiguous";

export interface PhraseBoundary {
  id: string;
  tick: number;
  source: PhraseBoundarySource;
  confidence: PhraseConfidence;
  locked?: boolean;
  /** 自动推导所依据的和声输入指纹；人工边界不使用该字段。 */
  inferenceFingerprint?: string;
  /** 保留旧结构以供用户核对，但不应再参与规则分析。 */
  stale?: boolean;
}

export interface NoteEvent {
  id: string;
  startTick: number;
  durationTicks: number;
  pitch: SpelledPitch;
  velocity: number;
  locked: boolean;
  spellingSource: "manual" | "migrated" | "midi-inferred";
  nonChordToneRole?: NonChordToneRole;
}

interface TrackBase {
  id: string;
  name: string;
  shortName: string;
  notes: NoteEvent[];
  visible: boolean;
  muted: boolean;
  solo: boolean;
  locked: boolean;
  volume: number;
  pan: number;
  program: number;
}

export interface VoiceTrack extends TrackBase {
  id: VoiceId;
  kind: "voice";
  voice: VoiceId;
  shortName: "S" | "A" | "T" | "B";
  participatesInHarmony: true;
  monophonic: true;
}

export interface AuxiliaryTrack extends TrackBase {
  kind: "auxiliary";
  role: "midi-import" | "reference" | "other";
  participatesInHarmony: false;
  monophonic: false;
  color?: string;
  /** 未设置时视为 false。 */
  showInScorePreview?: boolean;
}

export type Track = VoiceTrack | AuxiliaryTrack;

export interface ChordRegion {
  id: string;
  startTick: number;
  durationTicks: number;
  identity: ChordIdentity;
  semantics?: HarmonySemantics;
  locked: boolean;
}

export type ChordDisplayMode =
  | "functional"
  | "roman"
  | "absolute"
  | "functional-absolute"
  | "roman-absolute";

export interface ChordTrack {
  visible: boolean;
  locked: boolean;
  displayMode: ChordDisplayMode;
  regions: ChordRegion[];
  /** 已确认的终止式；候选由分析内核产出，确认后才落到这里。 */
  cadenceAnnotations: CadenceAnnotation[];
}

export interface LoopSettings {
  enabled: boolean;
  startTick: number;
  endTick: number;
}

export interface EditableRange {
  id: string;
  voiceIds: VoiceId[];
  fromTick: number;
  toTick: number;
  editable: boolean;
}

export interface VoiceRangeSettings {
  voiceRanges: Record<VoiceId, { minMidi: number; maxMidi: number }>;
  strictFourPartTexture: boolean;
}

export interface SatbSession {
  schema: typeof SATB_SESSION_SCHEMA;
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  lengthTicks: number;
  tempoEvents: TempoEvent[];
  meterEvents: MeterEvent[];
  keyEvents: KeyEvent[];
  tracks: Track[];
  chordTrack: ChordTrack;
  phraseBoundaries: PhraseBoundary[];
  loop: LoopSettings;
  editableRanges: EditableRange[];
  /** 由诊断引擎生成的稳定 ID；忽略只影响编辑器高亮，不删除诊断。 */
  ignoredDiagnosticIds: string[];
  voiceSettings: VoiceRangeSettings;
}

export const DEFAULT_MEASURE_COUNT = 4;

export function createVoiceTrack(voice: VoiceId): VoiceTrack {
  return {
    id: voice,
    kind: "voice",
    voice,
    name: voice,
    shortName: VOICE_SHORT_NAMES[voice],
    participatesInHarmony: true,
    monophonic: true,
    notes: [],
    visible: true,
    muted: false,
    solo: false,
    locked: false,
    volume: 0.85,
    pan: 0,
    program: 0,
  };
}

export function defaultVoiceRanges() {
  return {
    soprano: { ...DEFAULT_VOICE_RANGES.soprano },
    alto: { ...DEFAULT_VOICE_RANGES.alto },
    tenor: { ...DEFAULT_VOICE_RANGES.tenor },
    bass: { ...DEFAULT_VOICE_RANGES.bass },
  };
}

export function createEmptySession(
  options: {
    title?: string;
    measures?: number;
    bpm?: number;
    now?: Date;
  } = {},
): SatbSession {
  const measures = Math.max(
    1,
    Math.floor(options.measures ?? DEFAULT_MEASURE_COUNT),
  );
  const meter: MeterEvent = {
    id: createId("meter"),
    tick: 0,
    numerator: 4,
    denominator: 4,
  };
  const lengthTicks = measures * SATB_PPQ * 4;
  const timestamp = (options.now ?? new Date()).toISOString();
  return {
    schema: SATB_SESSION_SCHEMA,
    id: createId("session"),
    title: options.title ?? "SATB",
    createdAt: timestamp,
    updatedAt: timestamp,
    lengthTicks,
    tempoEvents: [{ id: createId("tempo"), tick: 0, bpm: options.bpm ?? 72 }],
    meterEvents: [meter],
    keyEvents: [
      {
        id: createId("key"),
        tick: 0,
        tonic: { step: "C", alter: 0 },
        mode: "major",
      },
    ],
    tracks: VOICE_ORDER.map((voice) => createVoiceTrack(voice)),
    chordTrack: {
      visible: true,
      locked: false,
      displayMode: "functional",
      regions: [],
      cadenceAnnotations: [],
    },
    phraseBoundaries: [],
    loop: { enabled: false, startTick: 0, endTick: lengthTicks },
    editableRanges: [],
    ignoredDiagnosticIds: [],
    voiceSettings: {
      voiceRanges: defaultVoiceRanges(),
      strictFourPartTexture: true,
    },
  };
}

export function cloneSession(session: SatbSession): SatbSession {
  return structuredClone(session);
}

export function allTracks(session: SatbSession): Track[] {
  return session.tracks;
}

export function voiceTracks(session: SatbSession): VoiceTrack[] {
  return session.tracks.filter(
    (track): track is VoiceTrack => track.kind === "voice",
  );
}

export function getTrack(
  session: SatbSession,
  trackId: TrackId,
): Track | undefined {
  return session.tracks.find((track) => track.id === trackId);
}

export function getVoiceTrack(
  session: SatbSession,
  voiceId: VoiceId,
): VoiceTrack | undefined {
  return session.tracks.find(
    (track): track is VoiceTrack =>
      track.kind === "voice" && track.voice === voiceId,
  );
}

export function touchSession(
  session: SatbSession,
  now: Date = new Date(),
): void {
  session.updatedAt = now.toISOString();
}

export function isMeterDenominator(value: number): value is MeterDenominator {
  return (METER_DENOMINATORS as readonly number[]).includes(value);
}
