import { describe, expect, it } from "vitest";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";
import { createEmptySession, getVoiceTrack } from "@/domain/satb/model/session";
import { createDefaultRuleProfile } from "@/domain/satb/model/ruleProfile";
import {
  SNAPSHOT_KIND,
  buildSnapshot,
  parseSnapshot,
  serializeSnapshot,
} from "@/features/satb/session/snapshot";

function sessionWithNote() {
  const session = createEmptySession();
  getVoiceTrack(session, "soprano")!.notes = [
    {
      id: "n1",
      startTick: 0,
      durationTicks: PPQ,
      pitch: spellMidi(72),
      velocity: 90,
      locked: false,
      spellingSource: "manual",
    },
  ];
  return session;
}

describe("会话快照", () => {
  it("导出后可完整还原会话与规则档案", () => {
    const session = sessionWithNote();
    const profile = createDefaultRuleProfile();
    const text = serializeSnapshot(buildSnapshot(session, profile));
    const parsed = parseSnapshot(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.snapshot.kind).toBe(SNAPSHOT_KIND);
    expect(parsed.snapshot.session.tracks[0].notes).toHaveLength(1);
    expect(Object.keys(parsed.snapshot.ruleProfile.builtin)).toHaveLength(67);
  });

  it("拒绝非快照文件、错误版本与坏会话", () => {
    const snapshot = buildSnapshot(
      sessionWithNote(),
      createDefaultRuleProfile(),
    );
    expect(parseSnapshot("not json")).toEqual({
      ok: false,
      error: { reason: "json" },
    });
    expect(
      parseSnapshot(JSON.stringify({ ...snapshot, kind: "other" })),
    ).toEqual({
      ok: false,
      error: { reason: "kind" },
    });
    expect(parseSnapshot(JSON.stringify({ ...snapshot, v: 99 }))).toEqual({
      ok: false,
      error: { reason: "version" },
    });

    const broken = {
      ...snapshot,
      session: { ...snapshot.session, lengthTicks: 0, tracks: [] },
    };
    const result = parseSnapshot(JSON.stringify(broken));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.reason).toBe("session");
    if (result.error.reason !== "session") return;
    expect(result.error.issues).toContain("lengthTicks");
  });

  it("快照内的档案按当前目录归一化", () => {
    const snapshot = buildSnapshot(
      sessionWithNote(),
      createDefaultRuleProfile(),
    );
    const payload = {
      ...snapshot,
      ruleProfile: {
        ...snapshot.ruleProfile,
        builtin: { ghost: { severity: "error", enabled: true } },
      },
    };
    const parsed = parseSnapshot(JSON.stringify(payload));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.snapshot.ruleProfile.builtin.ghost).toBeUndefined();
    expect(Object.keys(parsed.snapshot.ruleProfile.builtin)).toHaveLength(67);
  });
});
