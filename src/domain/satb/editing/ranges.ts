import { createId, isVoiceId, type VoiceId } from "../model/ids";
import {
  cloneSession,
  touchSession,
  type EditableRange,
  type SatbSession,
} from "../model/session";
import { editFailure, editSuccess, type EditResult } from "./result";

/** 可编辑区间、声部音域与诊断忽略设置。 */

export interface EditableRangeInput {
  id?: string;
  voiceIds: VoiceId[];
  fromTick: number;
  toTick: number;
  editable?: boolean;
}

export function upsertEditableRange(
  session: SatbSession,
  input: EditableRangeInput,
): EditResult {
  if (
    !Number.isInteger(input.fromTick) ||
    !Number.isInteger(input.toTick) ||
    input.fromTick < 0 ||
    input.toTick > session.lengthTicks ||
    input.toTick <= input.fromTick
  ) {
    return editFailure(session, "out-of-range");
  }
  if (input.voiceIds.length === 0 || !input.voiceIds.every(isVoiceId))
    return editFailure(session, "invalid-params");

  const range: EditableRange = {
    id: input.id ?? createId("range"),
    voiceIds: [...input.voiceIds],
    fromTick: input.fromTick,
    toTick: input.toTick,
    editable: input.editable ?? false,
  };
  const next = cloneSession(session);
  const index = next.editableRanges.findIndex((item) => item.id === range.id);
  if (index >= 0) next.editableRanges[index] = range;
  else next.editableRanges.push(range);
  next.editableRanges.sort((left, right) => left.fromTick - right.fromTick);
  touchSession(next);
  return editSuccess(next);
}

export function removeEditableRange(
  session: SatbSession,
  rangeId: string,
): EditResult {
  const exists = session.editableRanges.some((range) => range.id === rangeId);
  if (!exists) return editFailure(session, "not-found");
  const next = cloneSession(session);
  next.editableRanges = next.editableRanges.filter(
    (range) => range.id !== rangeId,
  );
  touchSession(next);
  return editSuccess(next);
}

export function setVoiceRange(
  session: SatbSession,
  voiceId: VoiceId,
  minMidi: number,
  maxMidi: number,
): EditResult {
  if (
    !Number.isInteger(minMidi) ||
    !Number.isInteger(maxMidi) ||
    minMidi < 0 ||
    maxMidi > 127 ||
    maxMidi <= minMidi
  ) {
    return editFailure(session, "invalid-params");
  }
  const next = cloneSession(session);
  next.voiceSettings.voiceRanges[voiceId] = { minMidi, maxMidi };
  touchSession(next);
  return editSuccess(next);
}

export function setStrictFourPartTexture(
  session: SatbSession,
  strict: boolean,
): EditResult {
  const next = cloneSession(session);
  next.voiceSettings.strictFourPartTexture = strict;
  touchSession(next);
  return editSuccess(next);
}

export function setDiagnosticIgnored(
  session: SatbSession,
  diagnosticId: string,
  ignored: boolean,
): EditResult {
  const next = cloneSession(session);
  const set = new Set(next.ignoredDiagnosticIds);
  if (ignored) set.add(diagnosticId);
  else set.delete(diagnosticId);
  next.ignoredDiagnosticIds = [...set];
  touchSession(next);
  return editSuccess(next);
}
