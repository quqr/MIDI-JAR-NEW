import { describe, expect, it } from "vitest";
import { canonicalJson } from "@/domain/satb/model/canonicalJson";

describe("canonicalJson", () => {
  it("键序不影响结果，undefined 字段被忽略", () => {
    expect(canonicalJson({ b: 1, a: 2, c: undefined })).toBe(
      canonicalJson({ a: 2, b: 1 }),
    );
  });

  it("数组顺序有语义，不会被排序", () => {
    expect(canonicalJson([2, 1])).not.toBe(canonicalJson([1, 2]));
  });

  it("嵌套结构递归稳定", () => {
    expect(canonicalJson({ x: [{ z: 1, y: 2 }] })).toBe(
      '{"x":[{"y":2,"z":1}]}',
    );
  });
});
