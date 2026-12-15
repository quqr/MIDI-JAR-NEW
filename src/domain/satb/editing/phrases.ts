import { createId } from "../model/ids";
import {
  cloneSession,
  touchSession,
  type PhraseBoundary,
  type SatbSession,
} from "../model/session";
import { editFailure, editSuccess, type EditResult } from "./result";

/**
 * 乐句边界编辑。
 * 语义对齐 SATB-Master `src/domain/editing.ts`；V1 不做终止式重算
 * （源实现在此处调用 `reconcileCadenceAnnotationStaleness`，属未移植能力）。
 */

export function addPhraseBoundary(
  session: SatbSession,
  tick: number,
): EditResult {
  if (!Number.isInteger(tick) || tick <= 0 || tick >= session.lengthTicks)
    return editFailure(session, "out-of-range");
  const existing = session.phraseBoundaries.find(
    (boundary) => boundary.tick === tick,
  );
  if (existing?.source === "manual") return editFailure(session, "duplicate");
  const next = cloneSession(session);
  if (existing) {
    next.phraseBoundaries = next.phraseBoundaries.map((boundary) => {
      if (boundary.id !== existing.id) return boundary;
      const manualBoundary: PhraseBoundary = {
        id: boundary.id,
        tick: boundary.tick,
        source: "manual",
        confidence: "certain",
      };
      if (boundary.locked) manualBoundary.locked = true;
      return manualBoundary;
    });
  } else {
    next.phraseBoundaries.push({
      id: createId("phrase-boundary"),
      tick,
      source: "manual",
      confidence: "certain",
    });
  }
  next.phraseBoundaries.sort((left, right) => left.tick - right.tick);
  touchSession(next);
  return editSuccess(next);
}

export function deletePhraseBoundary(
  session: SatbSession,
  boundaryId: string,
): EditResult {
  const boundary = session.phraseBoundaries.find(
    (item) => item.id === boundaryId,
  );
  if (!boundary) return editFailure(session, "not-found");
  if (boundary.locked) return editFailure(session, "locked");
  const next = cloneSession(session);
  next.phraseBoundaries = next.phraseBoundaries.filter(
    (item) => item.id !== boundaryId,
  );
  touchSession(next);
  return editSuccess(next);
}

export function setPhraseBoundaryLocked(
  session: SatbSession,
  boundaryId: string,
  locked: boolean,
): EditResult {
  const boundary = session.phraseBoundaries.find(
    (item) => item.id === boundaryId,
  );
  if (!boundary) return editFailure(session, "not-found");
  const next = cloneSession(session);
  const target = next.phraseBoundaries.find((item) => item.id === boundaryId);
  if (!target) return editFailure(session, "not-found");
  if (locked) target.locked = true;
  else delete target.locked;
  touchSession(next);
  return editSuccess(next);
}
