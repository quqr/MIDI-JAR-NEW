import { createId, isVoiceTrackId } from "../model/ids";
import {
  cloneSession,
  touchSession,
  type AuxiliaryTrack,
  type SatbSession,
  type Track,
} from "../model/session";
import {
  EDIT_ERROR_KEYS,
  editFailure,
  editSuccess,
  type EditError,
  type EditResult,
} from "./result";

/**
 * 轨道编辑：额外声部的增删改、通用轨道属性。
 * 语义对齐 SATB-Master `src/domain/editing.ts`。默认名称使用中性 ASCII，
 * 由 UI 负责本地化重命名。
 */

export type AuxiliaryTrackDetails = Partial<
  Pick<AuxiliaryTrack, "name" | "shortName" | "color" | "showInScorePreview">
>;

export interface AddAuxiliaryTrackOptions extends AuxiliaryTrackDetails {
  role?: AuxiliaryTrack["role"];
  program?: number;
}

export type TrackPatch = Partial<
  Pick<
    Track,
    "visible" | "muted" | "solo" | "locked" | "volume" | "pan" | "program"
  >
> &
  AuxiliaryTrackDetails;

const AUXILIARY_ROLES: readonly AuxiliaryTrack["role"][] = [
  "midi-import",
  "reference",
  "other",
];

function isHexColor(value: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value);
}

function auxiliaryDetailsError(details: AuxiliaryTrackDetails) {
  if (details.name !== undefined && !details.name.trim())
    return "invalid-params" as const;
  if (details.shortName !== undefined && !details.shortName.trim())
    return "invalid-params" as const;
  if (details.color !== undefined && !isHexColor(details.color))
    return "invalid-params" as const;
  if (
    details.showInScorePreview !== undefined &&
    typeof details.showInScorePreview !== "boolean"
  )
    return "invalid-params" as const;
  return undefined;
}

function shortNameFrom(name: string) {
  return Array.from(name.trim()).slice(0, 4).join("");
}

export type AddAuxiliaryTrackResult =
  | { ok: true; session: SatbSession; trackId: string }
  | { ok: false; error: EditError; session: SatbSession };

function auxiliaryFailure(
  session: SatbSession,
  code: EditError["code"],
): AddAuxiliaryTrackResult {
  return {
    ok: false,
    session,
    error: { code, messageKey: EDIT_ERROR_KEYS[code] },
  };
}

export function addAuxiliaryTrack(
  session: SatbSession,
  options: AddAuxiliaryTrackOptions = {},
): AddAuxiliaryTrackResult {
  const detailsError = auxiliaryDetailsError(options);
  if (detailsError) return auxiliaryFailure(session, detailsError);
  if (
    options.program !== undefined &&
    (!Number.isInteger(options.program) ||
      options.program < 0 ||
      options.program > 127)
  ) {
    return auxiliaryFailure(session, "invalid-params");
  }
  if (options.role !== undefined && !AUXILIARY_ROLES.includes(options.role))
    return auxiliaryFailure(session, "invalid-params");

  const usedIds = new Set(session.tracks.map((track) => track.id));
  let id = createId("aux");
  while (usedIds.has(id)) id = createId("aux");

  const usedNames = new Set(session.tracks.map((track) => track.name.trim()));
  let name = options.name?.trim();
  if (name === undefined) {
    let number = session.tracks.length - 3;
    do {
      name = `Track ${number++}`;
    } while (usedNames.has(name));
  }

  const track: AuxiliaryTrack = {
    id,
    name,
    shortName: options.shortName
      ? shortNameFrom(options.shortName)
      : shortNameFrom(name),
    color: options.color,
    kind: "auxiliary",
    role: options.role ?? "other",
    participatesInHarmony: false,
    monophonic: false,
    notes: [],
    visible: true,
    muted: false,
    solo: false,
    locked: false,
    volume: 0.85,
    pan: 0,
    program: options.program ?? 0,
    showInScorePreview: options.showInScorePreview ?? false,
  };

  const next = cloneSession(session);
  next.tracks.push(track);
  touchSession(next);
  return { ok: true, session: next, trackId: id };
}

export function updateTrack(
  session: SatbSession,
  trackId: string,
  patch: TrackPatch,
): EditResult {
  const track = session.tracks.find((item) => item.id === trackId);
  if (!track) return editFailure(session, "not-found");

  const { visible, muted, solo, locked, volume, pan, program } = patch;
  if (
    [visible, muted, solo, locked].some(
      (value) => value !== undefined && typeof value !== "boolean",
    )
  ) {
    return editFailure(session, "invalid-params");
  }
  if (
    volume !== undefined &&
    (!Number.isFinite(volume) || volume < 0 || volume > 1)
  )
    return editFailure(session, "invalid-params");
  if (pan !== undefined && (!Number.isFinite(pan) || pan < -1 || pan > 1))
    return editFailure(session, "invalid-params");
  if (
    program !== undefined &&
    (!Number.isInteger(program) || program < 0 || program > 127)
  ) {
    return editFailure(session, "invalid-params");
  }

  const { name, shortName, color, showInScorePreview } = patch;
  if (
    track.kind === "voice" &&
    [name, shortName, color, showInScorePreview].some(
      (value) => value !== undefined,
    )
  ) {
    return editFailure(session, "immutable-track");
  }
  const detailsError = auxiliaryDetailsError(patch);
  if (detailsError) return editFailure(session, detailsError);

  const next = cloneSession(session);
  const nextTrack = next.tracks.find((item) => item.id === trackId);
  if (!nextTrack) return editFailure(session, "not-found");
  if (visible !== undefined) nextTrack.visible = visible;
  if (muted !== undefined) nextTrack.muted = muted;
  if (solo !== undefined) nextTrack.solo = solo;
  if (locked !== undefined) nextTrack.locked = locked;
  if (volume !== undefined) nextTrack.volume = volume;
  if (pan !== undefined) nextTrack.pan = pan;
  if (program !== undefined) nextTrack.program = program;
  if (nextTrack.kind === "auxiliary") {
    if (name !== undefined) nextTrack.name = name.trim();
    if (shortName !== undefined) nextTrack.shortName = shortNameFrom(shortName);
    else if (name !== undefined)
      nextTrack.shortName = shortNameFrom(nextTrack.name);
    if (color !== undefined) nextTrack.color = color;
    if (showInScorePreview !== undefined)
      nextTrack.showInScorePreview = showInScorePreview;
  }
  touchSession(next);
  return editSuccess(next);
}

export function deleteAuxiliaryTrack(
  session: SatbSession,
  trackId: string,
): EditResult {
  if (isVoiceTrackId(trackId)) return editFailure(session, "immutable-track");
  const index = session.tracks.findIndex((track) => track.id === trackId);
  if (index === -1) return editFailure(session, "not-found");
  if (session.tracks[index].locked) return editFailure(session, "locked");

  const next = cloneSession(session);
  next.tracks.splice(index, 1);
  touchSession(next);
  return editSuccess(next);
}
