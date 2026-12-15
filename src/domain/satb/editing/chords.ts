import {
  chordDraftFromIdentity,
  harmonySemanticsCompatibleWithIdentity,
  inversionBassOptions,
  maximumInversionForDraft,
  resolveChordIdentity,
  semanticsFromChordDraft,
  type ChordDraft,
} from "../model/chord";
import { createId } from "../model/ids";
import { pitchClassEquals } from "../model/pitch";
import {
  cloneSession,
  touchSession,
  type ChordRegion,
  type ChordTrack,
  type SatbSession,
} from "../model/session";
import { keyAtTick } from "../model/time";
import { editFailure, editSuccess, type EditResult } from "./result";

/**
 * 和弦区段编辑命令。
 * 语义对齐 SATB-Master `src/domain/editing.ts`；`chordTrack.regions` 直接存于会话。
 */

function chordRegionsOverlap(a: ChordRegion, b: ChordRegion) {
  return (
    a.startTick < b.startTick + b.durationTicks &&
    b.startTick < a.startTick + a.durationTicks
  );
}

export function hasValidChordDraft(draft: ChordDraft) {
  const requiredInversion = draft.augmentedSixthVariant
    ? 0
    : draft.extensions?.includes(9)
      ? 0
      : draft.designation?.kind === "cadential64"
        ? 2
        : draft.designation?.kind === "neapolitan"
          ? 1
          : undefined;
  const maximumInversion = maximumInversionForDraft(draft);
  return (
    Number.isInteger(draft.degree) &&
    draft.degree >= 1 &&
    draft.degree <= 7 &&
    Number.isInteger(draft.degreeAlteration) &&
    draft.degreeAlteration >= -2 &&
    draft.degreeAlteration <= 2 &&
    Number.isInteger(draft.inversion) &&
    draft.inversion >= 0 &&
    draft.inversion <= maximumInversion &&
    (requiredInversion === undefined ||
      draft.inversion === requiredInversion) &&
    (draft.appliedTarget === undefined ||
      (Number.isInteger(draft.appliedTarget) &&
        draft.appliedTarget >= 1 &&
        draft.appliedTarget <= 7))
  );
}

function chordRegionErrorCode(
  session: SatbSession,
  region: ChordRegion,
  excludedIds = new Set<string>(),
) {
  if (
    !Number.isInteger(region.startTick) ||
    !Number.isInteger(region.durationTicks) ||
    region.durationTicks <= 0
  )
    return "invalid-params" as const;
  if (
    region.startTick < 0 ||
    region.startTick + region.durationTicks > session.lengthTicks
  )
    return "out-of-range" as const;
  if (
    region.semantics &&
    !hasValidChordDraft(
      chordDraftFromIdentity(region.identity, region.semantics),
    )
  )
    return "invalid-params" as const;
  if (
    region.semantics &&
    !harmonySemanticsCompatibleWithIdentity(
      region.identity,
      region.semantics,
      keyAtTick(session.keyEvents, region.startTick),
    )
  )
    return "invalid-params" as const;
  if (
    session.keyEvents.some(
      (event) =>
        event.tick > region.startTick &&
        event.tick < region.startTick + region.durationTicks,
    )
  ) {
    return "cross-key" as const;
  }
  if (
    session.chordTrack.regions.some(
      (candidate) =>
        !excludedIds.has(candidate.id) &&
        chordRegionsOverlap(candidate, region),
    )
  ) {
    return "overlap" as const;
  }
  return undefined;
}

export function addChordRegion(
  session: SatbSession,
  region: ChordRegion,
): EditResult {
  if (session.chordTrack.locked) return editFailure(session, "locked");
  const normalizedRegion = region.semantics
    ? {
        ...region,
        identity: resolveChordIdentity(
          chordDraftFromIdentity(region.identity, region.semantics),
          keyAtTick(session.keyEvents, region.startTick),
        ),
      }
    : region;
  const errorCode = chordRegionErrorCode(session, normalizedRegion);
  if (errorCode) return editFailure(session, errorCode);
  const next = cloneSession(session);
  next.chordTrack.regions.push(normalizedRegion);
  next.chordTrack.regions.sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export type ChordRegionPatch = Partial<
  Pick<ChordRegion, "startTick" | "durationTicks" | "locked">
> & {
  draft?: Partial<ChordDraft>;
  writtenBass?: ChordRegion["identity"]["bass"];
};

export function updateChordRegion(
  session: SatbSession,
  chordId: string,
  patch: ChordRegionPatch,
): EditResult {
  const current = session.chordTrack.regions.find(
    (region) => region.id === chordId,
  );
  if (!current) return editFailure(session, "not-found");
  if (session.chordTrack.locked) return editFailure(session, "locked");
  if (current.locked && patch.locked !== false)
    return editFailure(session, "locked");
  const { draft: draftPatch, writtenBass, ...directPatch } = patch;
  if (
    writtenBass &&
    (current.semantics ||
      draftPatch ||
      !inversionBassOptions(current.identity).some((tone) =>
        pitchClassEquals(tone, writtenBass),
      ))
  ) {
    return editFailure(session, "invalid-params");
  }
  let updated: ChordRegion = {
    ...current,
    ...directPatch,
    ...(writtenBass
      ? { identity: { ...current.identity, bass: writtenBass } }
      : {}),
  };
  if (current.semantics || draftPatch) {
    if (!current.semantics) return editFailure(session, "invalid-params");
    const draft = {
      ...chordDraftFromIdentity(current.identity, current.semantics),
      ...draftPatch,
      // 语义编辑视为一次新的用户确认，即使该区段此前是推导结果。
      source: "manual" as const,
    } as ChordDraft;
    if (!hasValidChordDraft(draft))
      return editFailure(session, "invalid-params");
    updated = {
      ...updated,
      semantics: semanticsFromChordDraft(draft),
      // 和弦移动跨过调性边界时，实体拼写必须跟随新位置重新解析。
      identity: resolveChordIdentity(
        draft,
        keyAtTick(session.keyEvents, updated.startTick),
      ),
    };
  }
  const errorCode = chordRegionErrorCode(session, updated, new Set([chordId]));
  if (errorCode) return editFailure(session, errorCode);
  const next = cloneSession(session);
  next.chordTrack.regions = next.chordTrack.regions
    .map((region) => (region.id === chordId ? updated : region))
    .sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export function transformChordRegions(
  session: SatbSession,
  chordIds: Set<string>,
  transform: (region: ChordRegion) => ChordRegion,
): EditResult {
  if (session.chordTrack.locked) return editFailure(session, "locked");
  const selected = session.chordTrack.regions.filter((region) =>
    chordIds.has(region.id),
  );
  if (selected.length === 0) return editFailure(session, "empty-selection");
  if (selected.some((region) => region.locked))
    return editFailure(session, "locked");

  const transformed = selected.map((region) => {
    const updated = transform(region);
    return updated.semantics
      ? {
          ...updated,
          // 批量移动也必须按新位置调性重算实体拼写，避免语义与实体分叉。
          identity: resolveChordIdentity(
            chordDraftFromIdentity(updated.identity, updated.semantics),
            keyAtTick(session.keyEvents, updated.startTick),
          ),
        }
      : updated;
  });
  for (const region of transformed) {
    const errorCode = chordRegionErrorCode(session, region, chordIds);
    if (errorCode) return editFailure(session, errorCode);
  }
  const ordered = [...transformed].sort((a, b) => a.startTick - b.startTick);
  if (
    ordered.some(
      (region, index) =>
        index > 0 && chordRegionsOverlap(ordered[index - 1], region),
    )
  ) {
    return editFailure(session, "overlap");
  }

  const replacements = new Map(
    transformed.map((region) => [region.id, region]),
  );
  const next = cloneSession(session);
  next.chordTrack.regions = next.chordTrack.regions
    .map((region) => replacements.get(region.id) ?? region)
    .sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export function deleteChordRegions(
  session: SatbSession,
  chordIds: Set<string>,
): EditResult {
  if (session.chordTrack.locked) return editFailure(session, "locked");
  const deletable = session.chordTrack.regions.filter(
    (region) => chordIds.has(region.id) && !region.locked,
  );
  if (deletable.length === 0) return editFailure(session, "empty-selection");
  const deletableIds = new Set(deletable.map((region) => region.id));
  const next = cloneSession(session);
  next.chordTrack.regions = next.chordTrack.regions.filter(
    (region) => !deletableIds.has(region.id),
  );
  touchSession(next);
  return editSuccess(next);
}

export function splitChordRegion(
  session: SatbSession,
  chordId: string,
  splitTick: number,
): EditResult {
  const current = session.chordTrack.regions.find(
    (region) => region.id === chordId,
  );
  if (!current) return editFailure(session, "not-found");
  if (session.chordTrack.locked || current.locked)
    return editFailure(session, "locked");
  const endTick = current.startTick + current.durationTicks;
  if (
    !Number.isInteger(splitTick) ||
    splitTick <= current.startTick ||
    splitTick >= endTick
  ) {
    return editFailure(session, "out-of-range");
  }
  const next = cloneSession(session);
  next.chordTrack.regions = next.chordTrack.regions
    .flatMap((region) =>
      region.id === chordId
        ? [
            { ...region, durationTicks: splitTick - region.startTick },
            {
              ...region,
              id: createId("chord"),
              startTick: splitTick,
              durationTicks: endTick - splitTick,
            },
          ]
        : region,
    )
    .sort((a, b) => a.startTick - b.startTick);
  touchSession(next);
  return editSuccess(next);
}

export function setChordTrackState(
  session: SatbSession,
  patch: Partial<Pick<ChordTrack, "visible" | "locked" | "displayMode">>,
): EditResult {
  if (session.chordTrack.locked && patch.locked !== false)
    return editFailure(session, "locked");
  const next = cloneSession(session);
  Object.assign(next.chordTrack, patch);
  touchSession(next);
  return editSuccess(next);
}
