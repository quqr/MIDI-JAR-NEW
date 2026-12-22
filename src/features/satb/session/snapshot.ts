import type { RuleProfile } from "@/domain/satb/model/ruleProfile";
import { normalizeRuleProfile } from "@/domain/satb/model/ruleProfile";
import type { SatbSession } from "@/domain/satb/model/session";
import { migrateSessionData } from "@/domain/satb/model/migrate";
import { validateSession } from "@/domain/satb/model/validate";

/**
 * 会话快照：本地备份格式，**不是工程格式**。
 * 不与源 `.satb` 往返，也不承诺跨版本兼容；解析失败必须整体拒绝，不做半覆盖。
 */

export const SNAPSHOT_KIND = "mj-satb-snapshot";
export const SNAPSHOT_VERSION = 1;

export interface SatbSnapshot {
  kind: typeof SNAPSHOT_KIND;
  v: typeof SNAPSHOT_VERSION;
  createdAt: string;
  session: SatbSession;
  ruleProfile: RuleProfile;
}

export function buildSnapshot(
  session: SatbSession,
  ruleProfile: RuleProfile,
  now: Date = new Date(),
): SatbSnapshot {
  return {
    kind: SNAPSHOT_KIND,
    v: SNAPSHOT_VERSION,
    createdAt: now.toISOString(),
    session,
    ruleProfile,
  };
}

export function serializeSnapshot(snapshot: SatbSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export type SnapshotParseError =
  | { reason: "json" }
  | { reason: "kind" }
  | { reason: "version" }
  | { reason: "session"; issues: string[] };

export type SnapshotParseResult =
  | { ok: true; snapshot: SatbSnapshot }
  | { ok: false; error: SnapshotParseError };

export function parseSnapshot(text: string): SnapshotParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: { reason: "json" } };
  }
  if (!parsed || typeof parsed !== "object")
    return { ok: false, error: { reason: "kind" } };
  const candidate = parsed as Partial<SatbSnapshot>;
  if (candidate.kind !== SNAPSHOT_KIND)
    return { ok: false, error: { reason: "kind" } };
  if (candidate.v !== SNAPSHOT_VERSION)
    return { ok: false, error: { reason: "version" } };
  if (!candidate.session || typeof candidate.session !== "object")
    return { ok: false, error: { reason: "session", issues: ["root"] } };

  const migrated = migrateSessionData(candidate.session);
  if (!migrated)
    return { ok: false, error: { reason: "session", issues: ["root"] } };
  const issues = validateSession(migrated);
  if (issues.length > 0)
    return {
      ok: false,
      error: { reason: "session", issues: issues.map((issue) => issue.path) },
    };

  return {
    ok: true,
    snapshot: {
      kind: SNAPSHOT_KIND,
      v: SNAPSHOT_VERSION,
      createdAt:
        typeof candidate.createdAt === "string"
          ? candidate.createdAt
          : new Date().toISOString(),
      session: migrated,
      ruleProfile: normalizeRuleProfile(candidate.ruleProfile),
    },
  };
}
