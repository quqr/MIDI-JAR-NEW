import { describe, it, expect } from "vitest";
import { Scale, ScaleType } from "tonal";
import {
  SCALE_GROUPS,
  allScaleEntries,
  scaleTypeName,
} from "@/views/ScaleExplorer/scaleData";

describe("scaleData", () => {
  it("无重复 id", () => {
    const ids = allScaleEntries().map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("每条音阶在 C 根音下均可解析出非空音符与音程", () => {
    for (const entry of allScaleEntries()) {
      const type = scaleTypeName(entry);
      const scale = Scale.get(`C ${type}`);
      const intervals = ScaleType.get(type).intervals;
      expect(
        intervals.length,
        `${entry.id}: 无音程定义`,
      ).toBeGreaterThan(0);
      expect(scale.empty, `${entry.id}: Scale.get 为空`).toBe(false);
      expect(scale.notes.length, `${entry.id}: 音符为空`).toBeGreaterThan(0);
      expect(scale.notes.length, `${entry.id}: 音符数与音程数不一致`).toBe(
        intervals.length,
      );
    }
  });
  it("每组均非空", () => {
    for (const group of SCALE_GROUPS) {
      expect(group.scales.length, `${group.id}: 组为空`).toBeGreaterThan(0);
    }
  });
});
