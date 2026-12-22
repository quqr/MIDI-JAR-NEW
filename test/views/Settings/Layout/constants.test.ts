import { describe, expect, it } from "vitest";
import {
  resetScopeForRoute,
  settingKeyForRoute,
} from "@/views/Settings/Layout/constants";

describe("settingKeyForRoute", () => {
  it("/settings/chords 索引页与子路由都映射到 chordDisplay", () => {
    expect(settingKeyForRoute("/settings/chords")).toBe("chordDisplay");
    expect(settingKeyForRoute("/settings/chords/cmaj7")).toBe("chordDisplay");
  });

  it("保留其它设置分组映射，未知路由返回空串", () => {
    expect(settingKeyForRoute("/settings/general")).toBe("general");
    expect(settingKeyForRoute("/settings/advanced-debug/foo")).toBe(
      "advancedDebug",
    );
    expect(settingKeyForRoute("/settings/unknown")).toBe("");
  });
});

describe("resetScopeForRoute", () => {
  it("可重置的设置页统一映射到对应重置 key", () => {
    expect(resetScopeForRoute("/settings/general")).toEqual({
      kind: "settings",
      key: "general",
    });
    expect(resetScopeForRoute("/settings/magic")).toEqual({
      kind: "settings",
      key: "magic",
    });
    expect(resetScopeForRoute("/settings/notation")).toEqual({
      kind: "settings",
      key: "notation",
    });
    expect(resetScopeForRoute("/settings/chord-dictionary")).toEqual({
      kind: "settings",
      key: "chordDictionary",
    });
    expect(resetScopeForRoute("/settings/piano")).toEqual({
      kind: "settings",
      key: "piano",
    });
    expect(resetScopeForRoute("/settings/chords")).toEqual({
      kind: "settings",
      key: "chordDisplay",
    });
    expect(resetScopeForRoute("/settings/chords/cmaj7")).toEqual({
      kind: "settings",
      key: "chordDisplay",
    });
  });

  it("瀑布流设置走独立 store 的重置作用域", () => {
    expect(resetScopeForRoute("/settings/waterfall-piano")).toEqual({
      kind: "waterfall",
    });
  });

  it("没有设置分组的路由不提供重置", () => {
    expect(resetScopeForRoute("/settings/routing")).toBeNull();
    expect(resetScopeForRoute("/settings/debug")).toBeNull();
    expect(resetScopeForRoute("/settings/advanced-debug")).toBeNull();
    expect(resetScopeForRoute("/settings/unknown")).toBeNull();
  });
});
