import { beforeEach, describe, expect, it } from "vitest";
import { defineComponent } from "vue";
import {
  getSettingsWidget,
  hasSettingsWidget,
  listSettingsWidgets,
  registerSettingsWidget,
  resetSettingsWidgetsForTest,
  resolveFieldWidget,
  unregisterSettingsWidget,
} from "@/components/Settings/widgets";
import { registerBuiltinSettingsWidgets } from "@/components/Settings/builtinWidgets";

const FakeWidget = defineComponent({ template: "<div>widget</div>" });

beforeEach(() => {
  resetSettingsWidgetsForTest();
});

describe("设置控件注册表", () => {
  it("注册、查询、列举与注销控件", () => {
    registerSettingsWidget("fakeWidget", FakeWidget);
    expect(hasSettingsWidget("fakeWidget")).toBe(true);
    expect(getSettingsWidget("fakeWidget")).toBe(FakeWidget);
    expect(listSettingsWidgets()).toEqual(["fakeWidget"]);
    expect(unregisterSettingsWidget("fakeWidget")).toBe(true);
    expect(hasSettingsWidget("fakeWidget")).toBe(false);
    expect(getSettingsWidget("fakeWidget")).toBeUndefined();
  });

  it("拒绝空 id，重复注册覆盖同一控件", () => {
    expect(() => registerSettingsWidget("  ", FakeWidget)).toThrow();
    const Other = defineComponent({ template: "<span>other</span>" });
    registerSettingsWidget("dup", FakeWidget);
    registerSettingsWidget("dup", Other);
    expect(getSettingsWidget("dup")).toBe(Other);
    expect(listSettingsWidgets()).toEqual(["dup"]);
  });

  it("仅 widget 字段解析自定义控件", () => {
    registerSettingsWidget("themePicker", FakeWidget);
    expect(
      resolveFieldWidget({
        key: "theme",
        control: "widget",
        widget: "themePicker",
      }),
    ).toBe(FakeWidget);
    expect(
      resolveFieldWidget({ key: "theme", control: "toggle" }),
    ).toBeUndefined();
    expect(
      resolveFieldWidget({ key: "theme", control: "widget" }),
    ).toBeUndefined();
    expect(
      resolveFieldWidget({
        key: "theme",
        control: "widget",
        widget: "missing",
      }),
    ).toBeUndefined();
  });

  it("内置控件注册包含主题、音源、谱面与数据面板控件", () => {
    registerBuiltinSettingsWidgets();
    expect(listSettingsWidgets().sort()).toEqual([
      "backgroundImage",
      "backupRestore",
      "cacheManagement",
      "chordAliasList",
      "chordDisabledList",
      "midiInputFilter",
      "noteInput",
      "themePicker",
      "toneSource",
      "vstPlugin",
    ]);
    expect(
      resolveFieldWidget({
        key: "theme",
        control: "widget",
        widget: "themePicker",
      }),
    ).toBeTruthy();
  });
});
