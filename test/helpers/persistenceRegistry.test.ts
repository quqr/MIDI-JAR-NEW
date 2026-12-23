import { describe, expect, it, vi } from "vitest";
import {
  PERSISTENCE_REGISTRY,
  assertRegistryVersion,
  getBackupKeys,
  getClearableKeys,
  getPersistenceEntry,
  isClearableKey,
  isPreservedKey,
  isProjectCacheName,
} from "@/helpers/persistenceRegistry";

describe("PERSISTENCE_REGISTRY", () => {
  it("键唯一且每个 v-data 信封都登记了版本号", () => {
    const keys = PERSISTENCE_REGISTRY.map((entry) => entry.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const entry of PERSISTENCE_REGISTRY) {
      if (entry.envelope === "v-data") {
        expect(typeof entry.version).toBe("number");
      }
    }
  });

  it("覆盖关键持久化键并区分存储介质", () => {
    const localKeys = PERSISTENCE_REGISTRY.filter(
      (entry) => entry.medium === "local",
    ).map((entry) => entry.key);
    for (const key of [
      "midi-jar-settings",
      "midi-jar-theme",
      "chord-quiz-settings",
      "chord-quiz-progress",
      "midi-jar-routes",
      "midi-jar-vst-state",
      "midi-jar-tone-source",
      "midi-jar-satb-session",
      "waterfall-piano-settings",
      "metronome-settings",
    ]) {
      expect(localKeys).toContain(key);
    }
    expect(getPersistenceEntry("chord-dictionary-recent")?.medium).toBe(
      "session",
    );
  });

  it("备份键包含设置/进度/路由/VST 路径，排除可重建状态与录制", () => {
    const backupKeys = getBackupKeys();
    for (const key of [
      "midi-jar-settings",
      "midi-jar-theme",
      "chord-quiz-settings",
      "chord-quiz-progress",
      "midi-jar-routes",
      "midi-jar-vst-state",
      "midi-jar-tone-source",
      "midi-jar-satb-session",
    ]) {
      expect(backupKeys).toContain(key);
    }
    for (const key of [
      "midi-jar-node-positions",
      "midi-jar-viewport",
      "midi-jar-window-state",
      "midi-jar-color-picker-recents",
      "waterfall-piano-recordings",
      "chord-dictionary-recent",
    ]) {
      expect(backupKeys).not.toContain(key);
    }
  });

  it("可清理键只包含显式 clearable 项", () => {
    const clearable = getClearableKeys();
    expect(clearable).toEqual(
      expect.arrayContaining([
        "midi-jar-node-positions",
        "midi-jar-viewport",
        "midi-jar-window-state",
        "midi-jar-color-picker-recents",
      ]),
    );
    for (const key of clearable) {
      expect(isClearableKey(key)).toBe(true);
      expect(isPreservedKey(key)).toBe(false);
    }
    expect(isPreservedKey("midi-jar-settings")).toBe(true);
    expect(isPreservedKey("midi-jar-theme")).toBe(true);
    expect(isClearableKey("midi-jar-settings")).toBe(false);
    expect(isClearableKey("chord-quiz-progress")).toBe(false);
    expect(isClearableKey("unknown-key")).toBe(false);
  });

  it("项目缓存按名称标记识别", () => {
    expect(isProjectCacheName("midi-jar-v1")).toBe(true);
    expect(isProjectCacheName("other-cache")).toBe(false);
  });

  it("版本不一致时告警，一致或未登记时不告警", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    assertRegistryVersion("midi-jar-settings", 2);
    assertRegistryVersion("unknown-key", 9);
    expect(warn).not.toHaveBeenCalled();
    assertRegistryVersion("midi-jar-settings", 3);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
