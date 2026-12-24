import { beforeEach, describe, expect, it } from "vitest";
import i18n from "@/locales/i18n";
import {
  searchSettings,
  settingsEntryDescription,
  settingsEntryLabel,
  settingsSearchEntries,
  type SearchTranslator,
} from "@/views/Settings/Layout/searchIndex";

const translator: SearchTranslator = {
  t: (key: string) => i18n.global.t(key),
  te: (key: string) => i18n.global.te(key),
};

beforeEach(() => {
  i18n.global.locale.value = "zh";
});

describe("设置搜索索引", () => {
  it("所有字段条目的 labelKey 都有对应文案，且 id 唯一", () => {
    const ids = new Set<string>();
    const missing: string[] = [];
    for (const entry of settingsSearchEntries) {
      if (!translator.te(entry.labelKey!)) {
        missing.push(`${entry.id} => ${entry.labelKey}`);
      }
      expect(ids.has(entry.id), entry.id).toBe(false);
      ids.add(entry.id);
    }
    expect(missing).toEqual([]);
  });

  it("搜索“光标”定位到 CursorSettings", () => {
    const results = searchSettings("光标", translator);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0]!.pageTo).toBe("/settings/cursor");
    expect(results.some((entry) => entry.pageTo === "/settings/cursor")).toBe(
      true,
    );
  });

  it("搜索字段名“悬停模式”命中光标页的 hoverMode 字段", () => {
    const results = searchSettings("悬停模式", translator);
    expect(
      results.some(
        (entry) =>
          entry.pageTo === "/settings/cursor" && entry.fieldKey === "hoverMode",
      ),
    ).toBe(true);
  });

  it("搜索“渐显”定位到 Waterfall 的出现提前量字段", () => {
    const results = searchSettings("渐显", translator);
    expect(results).toHaveLength(1);
    expect(results[0]!.pageTo).toBe("/settings/waterfall-piano");
    expect(results[0]!.fieldKey).toBe("lookAhead");
    expect(settingsEntryLabel(results[0]!, translator)).toBe("出现提前量");
  });

  it("搜索描述文案也能命中字段", () => {
    const results = searchSettings("释放琴键时刷新和弦检测", translator);
    expect(
      results.some(
        (entry) =>
          entry.pageTo === "/settings/chords" &&
          entry.fieldKey === "detectOnRelease",
      ),
    ).toBe(true);
  });

  it("多词搜索按 AND 匹配，页面级条目可单独命中", () => {
    expect(searchSettings("光标 悬停", translator).length).toBeGreaterThan(0);
    const pageOnly = searchSettings("高级调试", translator);
    expect(
      pageOnly.some(
        (entry) =>
          entry.pageTo === "/settings/advanced-debug" && !entry.fieldKey,
      ),
    ).toBe(true);
    expect(searchSettings("不存在的设置项", translator)).toHaveLength(0);
  });

  it("搜索“钢琴”定位到通用页的音源字段", () => {
    const results = searchSettings("钢琴", translator);
    expect(
      results.some(
        (entry) =>
          entry.pageTo === "/settings/general" &&
          entry.fieldKey === "toneSource",
      ),
    ).toBe(true);
  });

  it("说明文案仅在对应 i18n key 存在时返回", () => {
    const disabledChords = settingsSearchEntries.find(
      (entry) => entry.fieldKey === "disabledChords",
    )!;
    expect(settingsEntryDescription(disabledChords, translator)).toBe("");
  });
});
