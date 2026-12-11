import { describe, expect, it } from "vitest";
import zh from "@/locales/zh.json";
import en from "@/locales/en.json";
import satbZh from "@/locales/satb.zh.json";
import satbEn from "@/locales/satb.en.json";

function flatten(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(
    ([key, child]) => flatten(child, prefix ? `${prefix}.${key}` : key),
  );
}

describe("SATB i18n 命名空间", () => {
  it("中英文 key 完全对齐", () => {
    const zhKeys = flatten(satbZh).sort();
    const enKeys = flatten(satbEn).sort();
    expect(enKeys).toEqual(zhKeys);
  });

  it("导航与首页文案在两种语言中都存在", () => {
    for (const locale of [zh, en]) {
      expect(locale.nav.satbWorkbench).toBeTruthy();
      expect(locale.home.moduleDescriptions.satbWorkbench).toBeTruthy();
    }
  });

  it("编辑错误码引用的 key 都有对应文案", () => {
    const keys = flatten(satbZh);
    for (const code of [
      "locked",
      "invalidParams",
      "outOfRange",
      "overlap",
      "notFound",
      "duplicate",
      "immutableTrack",
      "crossKey",
      "emptySelection",
    ]) {
      expect(keys).toContain(`edit.error.${code}`);
    }
  });
});
