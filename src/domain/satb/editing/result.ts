import type { SatbSession } from "../model/session";

/** 编辑失败的稳定原因码；UI 负责映射到 i18n 文案。 */
export type EditErrorCode =
  | "locked"
  | "invalid-params"
  | "out-of-range"
  | "overlap"
  | "not-found"
  | "duplicate"
  | "immutable-track"
  | "cross-key"
  | "empty-selection";

export interface EditError {
  code: EditErrorCode;
  /** i18n key，例如 `satb.edit.error.outOfRange`。 */
  messageKey: string;
}

export type EditResult =
  | { ok: true; session: SatbSession }
  | { ok: false; error: EditError; session: SatbSession };

export const EDIT_ERROR_KEYS: Readonly<Record<EditErrorCode, string>> =
  Object.freeze({
    locked: "satb.edit.error.locked",
    "invalid-params": "satb.edit.error.invalidParams",
    "out-of-range": "satb.edit.error.outOfRange",
    overlap: "satb.edit.error.overlap",
    "not-found": "satb.edit.error.notFound",
    duplicate: "satb.edit.error.duplicate",
    "immutable-track": "satb.edit.error.immutableTrack",
    "cross-key": "satb.edit.error.crossKey",
    "empty-selection": "satb.edit.error.emptySelection",
  });

export function editFailure(
  session: SatbSession,
  code: EditErrorCode,
): EditResult {
  return {
    ok: false,
    session,
    error: { code, messageKey: EDIT_ERROR_KEYS[code] },
  };
}

export function editSuccess(session: SatbSession): EditResult {
  return { ok: true, session };
}
