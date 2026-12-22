import { isObject } from "@/helpers/object";
import { createLogger } from "@/utils/logger";
import {
  getBackupKeys,
  getPersistenceEntry,
  type PersistenceRegistryEntry,
} from "@/helpers/persistenceRegistry";

const logger = createLogger("Backup");

export const BACKUP_FORMAT = "midi-jar-backup";
export const BACKUP_VERSION = 1;
/** 当前应用版本，写入备份文件头；不依赖运行环境 */
export const BACKUP_APP_VERSION = "2.0.0";

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: number;
  appVersion: string;
  exportedAt: string;
  data: Record<string, unknown>;
}

export interface BackupExportResult {
  backup: BackupFile;
  /** 实际写入 data 的注册表键 */
  includedKeys: string[];
  /** 注册表允许备份但本地不存在（或无法解析）的键 */
  missingKeys: string[];
  invalidKeys: string[];
}

export type BackupImportError =
  | "json"
  | "format"
  | "version"
  | "data"
  | "invalid-keys"
  | "write";

export type BackupImportSkipReason = "unknown" | "not-backupable" | "invalid";

export interface BackupImportResult {
  ok: boolean;
  /** 全局失败原因（导入被整体拒绝时） */
  error?: BackupImportError;
  /** 因校验失败而拒绝写入的已知键 */
  invalidKeys?: string[];
  /** 成功写入的键 */
  applied: string[];
  /** 被忽略的键及原因（未知键 / 不进入备份的键 / 非法值） */
  skipped: Array<{ key: string; reason: BackupImportSkipReason }>;
  /** 注册表可备份但备份文件中缺失的键（保持原值不变） */
  missing: string[];
}

function readStorageLocal(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

/** 按 REL-01 注册表导出可备份的本地键（保留现有值形态：信封或裸 JSON 值） */
export function buildBackup(
  storage: Storage = localStorage,
  now: Date = new Date(),
): BackupExportResult {
  const data: Record<string, unknown> = {};
  const includedKeys: string[] = [];
  const missingKeys: string[] = [];
  const invalidKeys: string[] = [];
  for (const key of getBackupKeys()) {
    const raw = readStorageLocal(storage, key);
    if (raw === null) {
      missingKeys.push(key);
      continue;
    }
    try {
      data[key] = JSON.parse(raw) as unknown;
      includedKeys.push(key);
    } catch (e) {
      invalidKeys.push(key);
      logger.warn(`导出跳过无法解析的键 ${key}: ${String(e)}`);
    }
  }
  return {
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      appVersion: BACKUP_APP_VERSION,
      exportedAt: now.toISOString(),
      data,
    },
    includedKeys,
    missingKeys,
    invalidKeys,
  };
}

export function serializeBackup(result: BackupExportResult): string {
  return JSON.stringify(result.backup, null, 2);
}

/**
 * 逐键校验备份值。只做结构/类型校验与版本上限检查；
 * 旧版本信封允许写入，之后由各 store 的 createPersisted.load() 迁移或安全回落。
 */
function validateBackupValue(
  entry: PersistenceRegistryEntry,
  value: unknown,
): boolean {
  if (entry.envelope === "v-data") {
    if (!isObject(value) || typeof value.v !== "number") return false;
    if (!("data" in value)) return false;
    if (!Number.isInteger(value.v) || value.v < 1) return false;
    const current = entry.version ?? 1;
    // 高于当前代码的版本不接收，避免把未来结构写给旧代码
    return value.v <= current;
  }
  switch (entry.key) {
    case "midi-jar-theme":
      return typeof value === "string" && value.length > 0;
    case "midi-jar-routes":
      return Array.isArray(value);
    case "midi-jar-vst-state":
    case "midi-jar-tone-source":
      return isObject(value);
    case "tuner-settings":
      return (
        isObject(value) &&
        value.version === 1 &&
        typeof value.a4Frequency === "number" &&
        Number.isFinite(value.a4Frequency)
      );
    default:
      if (entry.envelope === "legacy") return isObject(value);
      return value !== null && value !== undefined;
  }
}

type ParseOutcome =
  | { ok: true; file: BackupFile }
  | { ok: false; error: BackupImportError };

export function parseBackup(text: string): ParseOutcome {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "json" };
  }
  if (!isObject(raw)) return { ok: false, error: "format" };
  if (raw.format !== BACKUP_FORMAT) return { ok: false, error: "format" };
  const version = raw.version;
  if (
    typeof version !== "number" ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    return { ok: false, error: "version" };
  }
  if (version > BACKUP_VERSION) return { ok: false, error: "version" };
  if (!isObject(raw.data)) return { ok: false, error: "data" };
  return {
    ok: true,
    file: {
      format: BACKUP_FORMAT,
      version,
      appVersion: typeof raw.appVersion === "string" ? raw.appVersion : "",
      exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
      data: raw.data as Record<string, unknown>,
    },
  };
}

export function importBackupText(
  text: string,
  storage: Storage = localStorage,
): BackupImportResult {
  const parsed = parseBackup(text);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      applied: [],
      skipped: [],
      missing: [],
    };
  }
  return applyBackup(parsed.file, storage);
}

/**
 * 原子导入：先全量校验再写入。任一已知键非法 → 整体拒绝且不改动现有数据；
 * 写入过程抛错（配额等）→ 用快照回滚已写键。未知键忽略并报告。
 */
export function applyBackup(
  file: BackupFile,
  storage: Storage = localStorage,
): BackupImportResult {
  const backupKeys = getBackupKeys();
  const backupKeySet = new Set(backupKeys);
  const missing = backupKeys.filter((key) => !(key in file.data));
  const skipped: Array<{ key: string; reason: BackupImportSkipReason }> = [];
  const invalidKeys: string[] = [];
  const toWrite = new Map<string, string>();

  for (const [key, value] of Object.entries(file.data)) {
    const entry = getPersistenceEntry(key);
    if (!entry) {
      skipped.push({ key, reason: "unknown" });
      continue;
    }
    if (!backupKeySet.has(key)) {
      skipped.push({ key, reason: "not-backupable" });
      continue;
    }
    if (!validateBackupValue(entry, value)) {
      invalidKeys.push(key);
      skipped.push({ key, reason: "invalid" });
      continue;
    }
    toWrite.set(key, JSON.stringify(value));
  }

  if (invalidKeys.length > 0) {
    return {
      ok: false,
      error: "invalid-keys",
      invalidKeys,
      applied: [],
      skipped,
      missing,
    };
  }

  const snapshot = new Map<string, string | null>();
  for (const key of toWrite.keys()) {
    snapshot.set(key, readStorageLocal(storage, key));
  }
  const applied: string[] = [];
  try {
    for (const [key, serialized] of toWrite) {
      storage.setItem(key, serialized);
      applied.push(key);
    }
  } catch (e) {
    logger.warn(`写入备份失败，回滚已写键: ${String(e)}`);
    for (const key of applied) {
      const previous = snapshot.get(key) ?? null;
      try {
        if (previous === null) storage.removeItem(key);
        else storage.setItem(key, previous);
      } catch {
        // 回滚单键失败时继续恢复其余键
      }
    }
    return { ok: false, error: "write", applied: [], skipped, missing };
  }
  return { ok: true, applied, skipped, missing };
}
