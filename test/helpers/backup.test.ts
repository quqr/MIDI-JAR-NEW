import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyBackup,
  buildBackup,
  BACKUP_FORMAT,
  BACKUP_VERSION,
  importBackupText,
  parseBackup,
  serializeBackup,
  type BackupFile,
} from "@/helpers/backup";

const SETTINGS_KEY = "midi-jar-settings";
const THEME_KEY = "midi-jar-theme";
const PROGRESS_KEY = "chord-quiz-progress";
const ROUTES_KEY = "midi-jar-routes";
const VST_KEY = "midi-jar-vst-state";

function seedData() {
  localStorage.setItem(
    SETTINGS_KEY,
    JSON.stringify({ v: 2, data: { general: { language: "zh" } } }),
  );
  localStorage.setItem(THEME_KEY, JSON.stringify("dark"));
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({ v: 1, data: { byChord: { C: { box: 3 } } } }),
  );
  localStorage.setItem(ROUTES_KEY, JSON.stringify([{ id: "r1" }]));
  localStorage.setItem(
    VST_KEY,
    JSON.stringify({ selectedPluginPath: "/vst/a.dll", customScanPaths: [] }),
  );
  // 不应进入备份的数据
  localStorage.setItem(
    "midi-jar-window-state",
    JSON.stringify({ width: 1200 }),
  );
  localStorage.setItem(
    "waterfall-piano-recordings",
    JSON.stringify([{ m: 60 }]),
  );
  localStorage.setItem(
    "midi-jar-node-positions",
    JSON.stringify({ n: { x: 1 } }),
  );
  sessionStorage.setItem("chord-dictionary-recent", JSON.stringify(["Cmaj7"]));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("备份导出", () => {
  it("按注册表包含关键键，排除缓存/录制/窗口状态/sessionStorage", () => {
    seedData();
    const result = buildBackup(
      localStorage,
      new Date("2026-12-22T00:00:00.000Z"),
    );
    expect(result.backup.format).toBe(BACKUP_FORMAT);
    expect(result.backup.version).toBe(BACKUP_VERSION);
    expect(result.backup.exportedAt).toBe("2026-12-22T00:00:00.000Z");
    for (const key of [
      SETTINGS_KEY,
      THEME_KEY,
      PROGRESS_KEY,
      ROUTES_KEY,
      VST_KEY,
    ]) {
      expect(result.includedKeys).toContain(key);
      expect(result.backup.data[key]).toBeDefined();
    }
    for (const key of [
      "midi-jar-window-state",
      "waterfall-piano-recordings",
      "midi-jar-node-positions",
      "chord-dictionary-recent",
    ]) {
      expect(result.includedKeys).not.toContain(key);
      expect(key in result.backup.data).toBe(false);
    }
    expect(result.missingKeys).toContain("midi-jar-satb-session");
    // 保留版本信封
    expect(result.backup.data[SETTINGS_KEY]).toEqual({
      v: 2,
      data: { general: { language: "zh" } },
    });
  });

  it("保留原始值形态并报告无法解析的键", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify("emerald"));
    localStorage.setItem(ROUTES_KEY, "{ broken");
    const result = buildBackup();
    expect(result.backup.data[THEME_KEY]).toBe("emerald");
    expect(result.invalidKeys).toEqual([ROUTES_KEY]);
    expect(result.includedKeys).not.toContain(ROUTES_KEY);
  });
});

describe("备份导入", () => {
  it("导出→清空→导入后关键项恢复，非备份键不受影响", () => {
    seedData();
    const text = serializeBackup(buildBackup());
    const expected = {
      settings: localStorage.getItem(SETTINGS_KEY),
      theme: localStorage.getItem(THEME_KEY),
      progress: localStorage.getItem(PROGRESS_KEY),
      routes: localStorage.getItem(ROUTES_KEY),
      vst: localStorage.getItem(VST_KEY),
    };
    localStorage.clear();
    localStorage.setItem("midi-jar-window-state", JSON.stringify({ w: 1 }));
    const result = importBackupText(text);
    expect(result.ok).toBe(true);
    expect(result.applied).toEqual(
      expect.arrayContaining([
        SETTINGS_KEY,
        THEME_KEY,
        PROGRESS_KEY,
        ROUTES_KEY,
        VST_KEY,
      ]),
    );
    expect(localStorage.getItem(SETTINGS_KEY)).toBe(expected.settings);
    expect(localStorage.getItem(THEME_KEY)).toBe(expected.theme);
    expect(localStorage.getItem(PROGRESS_KEY)).toBe(expected.progress);
    expect(localStorage.getItem(ROUTES_KEY)).toBe(expected.routes);
    expect(localStorage.getItem(VST_KEY)).toBe(expected.vst);
    expect(localStorage.getItem("midi-jar-window-state")).toBe(
      JSON.stringify({ w: 1 }),
    );
  });

  it("损坏 JSON 被拒绝且原数据不变", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify("dark"));
    const result = importBackupText("{ not json");
    expect(result.ok).toBe(false);
    expect(result.error).toBe("json");
    expect(localStorage.getItem(THEME_KEY)).toBe(JSON.stringify("dark"));
  });

  it("format 不匹配或版本不受支持时拒绝", () => {
    expect(
      parseBackup(JSON.stringify({ format: "x", version: 1, data: {} })),
    ).toEqual({ ok: false, error: "format" });
    expect(
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 99, data: {} }),
      ),
    ).toEqual({ ok: false, error: "version" });
    expect(
      parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1 })),
    ).toEqual({ ok: false, error: "data" });
  });

  it("单个已知键非法时整体拒绝，不半写入", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify("dark"));
    localStorage.setItem(ROUTES_KEY, JSON.stringify(["old"]));
    const file: BackupFile = {
      format: BACKUP_FORMAT,
      version: 1,
      appVersion: "2.0.0",
      exportedAt: "2026-12-22T00:00:00.000Z",
      data: {
        [THEME_KEY]: "light",
        // 版本高于当前，非法
        [SETTINGS_KEY]: { v: 99, data: {} },
      },
    };
    const result = applyBackup(file);
    expect(result.ok).toBe(false);
    expect(result.error).toBe("invalid-keys");
    expect(result.invalidKeys).toEqual([SETTINGS_KEY]);
    expect(localStorage.getItem(THEME_KEY)).toBe(JSON.stringify("dark"));
  });

  it("旧版本信封允许导入，由 store 加载时迁移", () => {
    const result = applyBackup({
      format: BACKUP_FORMAT,
      version: 1,
      appVersion: "1.0.0",
      exportedAt: "2025-01-01T00:00:00.000Z",
      data: {
        [SETTINGS_KEY]: { v: 1, data: { general: { language: "zh-CN" } } },
      },
    });
    expect(result.ok).toBe(true);
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).v).toBe(1);
  });

  it("未知键与不进入备份的键被忽略并报告，缺失键保持原值", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify("dark"));
    const result = applyBackup({
      format: BACKUP_FORMAT,
      version: 1,
      appVersion: "2.0.0",
      exportedAt: "2026-12-22T00:00:00.000Z",
      data: {
        "some-unknown-key": { a: 1 },
        "midi-jar-window-state": { width: 1 },
        [ROUTES_KEY]: [{ id: "r2" }],
      },
    });
    expect(result.ok).toBe(true);
    expect(result.applied).toEqual([ROUTES_KEY]);
    expect(result.skipped).toEqual(
      expect.arrayContaining([
        { key: "some-unknown-key", reason: "unknown" },
        { key: "midi-jar-window-state", reason: "not-backupable" },
      ]),
    );
    expect(result.missing).toContain(THEME_KEY);
    expect(localStorage.getItem(THEME_KEY)).toBe(JSON.stringify("dark"));
    expect(localStorage.getItem("midi-jar-window-state")).toBeNull();
  });

  it("空数据备份合法：不写入任何键并报告全部缺失", () => {
    const result = applyBackup({
      format: BACKUP_FORMAT,
      version: 1,
      appVersion: "2.0.0",
      exportedAt: "2026-12-22T00:00:00.000Z",
      data: {},
    });
    expect(result.ok).toBe(true);
    expect(result.applied).toEqual([]);
    expect(result.missing.length).toBeGreaterThan(10);
  });

  it("写入中途失败时回滚已写键", () => {
    localStorage.setItem(THEME_KEY, JSON.stringify("dark"));
    localStorage.setItem(ROUTES_KEY, JSON.stringify(["old"]));
    const originalSetItem = Storage.prototype.setItem;
    const spy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(function (this: Storage, key: string, value: string) {
        if (key === ROUTES_KEY) throw new Error("quota exceeded");
        originalSetItem.call(this, key, value);
      });
    const result = applyBackup({
      format: BACKUP_FORMAT,
      version: 1,
      appVersion: "2.0.0",
      exportedAt: "2026-12-22T00:00:00.000Z",
      data: {
        [THEME_KEY]: "light",
        [ROUTES_KEY]: [{ id: "new" }],
      },
    });
    expect(result.ok).toBe(false);
    expect(result.error).toBe("write");
    expect(localStorage.getItem(THEME_KEY)).toBe(JSON.stringify("dark"));
    expect(localStorage.getItem(ROUTES_KEY)).toBe(JSON.stringify(["old"]));
    spy.mockRestore();
  });
});
