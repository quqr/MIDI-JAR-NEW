import { describe, expect, it } from "vitest";
import { detect } from "@/helpers/chord-detect";

describe("chord-detect.detect", () => {
  it("空输入返回空数组", () => {
    expect(detect([])).toEqual([]);
  });

  it("识别大三和弦（tonal 输出大写 M 别名）", () => {
    expect(detect(["C", "E", "G"])).toContain("CM");
  });

  it("识别小三和弦", () => {
    expect(detect(["C", "Eb", "G"])).toContain("Cm");
  });

  it("disabledChords 按主别名过滤", () => {
    // C E G B D 在 tonal 下唯一识别为 Cmaj9
    const all = detect(["C", "E", "G", "B", "D"]);
    expect(all).toEqual(["Cmaj9"]);
    const filtered = detect(["C", "E", "G", "B", "D"], {
      disabledChords: ["maj9"],
    });
    expect(filtered).toEqual([]);
  });

  it("禁用其他类型不影响目标结果", () => {
    const filtered = detect(["C", "E", "G"], { disabledChords: ["maj9"] });
    expect(filtered).toContain("CM");
  });

  it("disabledChords 为空数组时不过滤", () => {
    expect(detect(["C", "E", "G"], { disabledChords: [] })).toEqual(
      detect(["C", "E", "G"]),
    );
  });
});
