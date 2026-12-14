import { describe, expect, it } from "vitest";
import { SATB_SESSION_SCHEMA } from "@/domain/satb/model/constants";
import { migrateSessionData } from "@/domain/satb/model/migrate";
import { createEmptySession } from "@/domain/satb/model/session";
import { validateSession } from "@/domain/satb/model/validate";

/** 模拟磁盘上的 v1 会话：没有 cadenceAnnotations 等后加字段。 */
function legacySession() {
  const session = createEmptySession() as unknown as Record<string, unknown>;
  session.schema = 1;
  const chordTrack = session.chordTrack as Record<string, unknown>;
  delete chordTrack.cadenceAnnotations;
  return session;
}

describe("会话结构迁移", () => {
  it("补齐旧会话缺失的容器字段并抬到当前 schema", () => {
    const migrated = migrateSessionData(legacySession());
    expect(migrated).not.toBeNull();
    if (!migrated) return;
    expect(migrated.schema).toBe(SATB_SESSION_SCHEMA);
    expect(migrated.chordTrack.cadenceAnnotations).toEqual([]);
    expect(validateSession(migrated)).toEqual([]);
  });

  it("保留已有终止式标注，不覆盖用户确认结果", () => {
    const session = createEmptySession();
    session.chordTrack.cadenceAnnotations = [
      {
        id: "c1",
        phraseId: "p1",
        fromTick: 0,
        toTick: 1920,
        kind: "full",
        source: "manual",
        confidence: "certain",
        locked: false,
      },
    ];
    const migrated = migrateSessionData(JSON.parse(JSON.stringify(session)));
    expect(migrated?.chordTrack.cadenceAnnotations).toHaveLength(1);
  });

  it("拒绝未来版本的会话，避免静默丢字段", () => {
    const future = { ...legacySession(), schema: SATB_SESSION_SCHEMA + 1 };
    expect(migrateSessionData(future)).toBeNull();
  });

  it("非对象输入返回 null", () => {
    expect(migrateSessionData(null)).toBeNull();
    expect(migrateSessionData("satb")).toBeNull();
    expect(migrateSessionData([1, 2, 3])).toBeNull();
  });

  it("迁移不改动传入对象", () => {
    const raw = legacySession();
    migrateSessionData(raw);
    expect((raw.chordTrack as Record<string, unknown>).cadenceAnnotations).toBe(
      undefined,
    );
  });
});
