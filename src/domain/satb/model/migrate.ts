import { SATB_SESSION_SCHEMA } from "./constants";
import type { SatbSession } from "./session";

/**
 * 结构迁移：把磁盘上的旧会话补齐到当前 schema。
 * 只补缺失的容器字段并抬版本，不改语义；判定是否可用仍交给 `validateSession`。
 * 返回 null 表示结构无法识别（例如来自未来版本），调用方应回落到默认会话。
 */

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function ensureArray(container: Record<string, unknown>, key: string) {
  if (!Array.isArray(container[key])) container[key] = [];
}

export function migrateSessionData(raw: unknown): SatbSession | null {
  const input = asRecord(raw);
  if (!input) return null;
  const schema = typeof input.schema === "number" ? input.schema : 0;
  // 来自更高版本的会话不做猜测，宁可让用户重新导入。
  if (schema > SATB_SESSION_SCHEMA) return null;

  // 迁移必须返回新对象：调用方（持久化加载、快照解析）可能还在引用入参。
  let data: Record<string, unknown>;
  try {
    data = structuredClone(raw) as Record<string, unknown>;
  } catch {
    return null;
  }

  for (const key of [
    "tempoEvents",
    "meterEvents",
    "keyEvents",
    "tracks",
    "phraseBoundaries",
    "editableRanges",
    "ignoredDiagnosticIds",
  ]) {
    ensureArray(data, key);
  }

  const chordTrack = asRecord(data.chordTrack);
  if (chordTrack) {
    ensureArray(chordTrack, "regions");
    ensureArray(chordTrack, "cadenceAnnotations");
  }

  for (const track of data.tracks as unknown[]) {
    const record = asRecord(track);
    if (!record) continue;
    ensureArray(record, "notes");
  }

  data.schema = SATB_SESSION_SCHEMA;
  if (typeof data.lengthTicks !== "number") data.lengthTicks = 0;
  return data as unknown as SatbSession;
}
