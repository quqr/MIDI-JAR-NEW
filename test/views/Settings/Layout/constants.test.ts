import { describe, expect, it } from "vitest";
import { settingKeyForRoute } from "@/views/Settings/Layout/constants";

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
