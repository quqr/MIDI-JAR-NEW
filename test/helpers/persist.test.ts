import { describe, it, expect, beforeEach, vi, afterEach } from "vitest";
import { createPersisted } from "@/helpers/persist";

interface Sample {
  a: number;
  b: { c: string };
}

const defaults = (): Sample => ({ a: 1, b: { c: "x" } });

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createPersisted 读取", () => {
  it("无存储时返回默认值并标记 empty", () => {
    const p = createPersisted<Sample>({
      key: "k",
      version: 1,
      defaults,
    });
    const r = p.load();
    expect(r.source).toBe("empty");
    expect(r.value).toEqual(defaults());
  });

  it("信封命中时直接返回并按默认值深度补全", () => {
    localStorage.setItem(
      "k",
      JSON.stringify({ v: 1, data: { a: 5, b: { extra: true } } }),
    );
    const p = createPersisted<Sample>({ key: "k", version: 1, defaults });
    const r = p.load();
    expect(r.source).toBe("stored");
    expect(r.value.a).toBe(5);
    expect(r.value.b.c).toBe("x");
  });

  it("裸对象按 v1 处理，执行迁移后升级信封并回写", () => {
    localStorage.setItem("k", JSON.stringify({ a: 9 }));
    const p = createPersisted<Sample>({
      key: "k",
      version: 2,
      defaults,
      migrations: {
        1: (data) => ({ ...(data as object), a: 42 }),
      },
    });
    const r = p.load();
    expect(r.source).toBe("migrated");
    expect(r.value.a).toBe(42);
    const saved = JSON.parse(localStorage.getItem("k") as string);
    expect(saved.v).toBe(2);
    expect(saved.data.a).toBe(42);
  });

  it("readLegacy 可识别第二种历史信封", () => {
    localStorage.setItem("k", JSON.stringify({ version: 1, params: { a: 7 } }));
    const p = createPersisted<Sample>({
      key: "k",
      version: 1,
      defaults,
      readLegacy: (raw) => {
        const r = raw as { version?: number; params?: unknown };
        return { data: r.params, version: r.version ?? 1 };
      },
    });
    expect(p.load().value.a).toBe(7);
  });

  it("存储版本高于当前（降级运行）回落默认值", () => {
    localStorage.setItem("k", JSON.stringify({ v: 99, data: { a: 3 } }));
    const p = createPersisted<Sample>({ key: "k", version: 2, defaults });
    const r = p.load();
    expect(r.source).toBe("reset");
    expect(r.value).toEqual(defaults());
  });

  it("缺少迁移步骤时回落默认值，而不是带着半旧数据运行", () => {
    localStorage.setItem("k", JSON.stringify({ v: 1, data: { a: 3 } }));
    const p = createPersisted<Sample>({ key: "k", version: 3, defaults });
    expect(p.load().source).toBe("reset");
    expect(p.load().value).toEqual(defaults());
  });

  it("损坏 JSON 回落默认值", () => {
    localStorage.setItem("k", "{ not json");
    const p = createPersisted<Sample>({ key: "k", version: 1, defaults });
    expect(p.load().source).toBe("reset");
  });
});

describe("createPersisted 写入", () => {
  it("save 防抖：未到时间不落盘，flush 立即落盘", () => {
    vi.useFakeTimers();
    const p = createPersisted<Sample>({
      key: "k",
      version: 1,
      defaults,
      debounceMs: 300,
    });
    p.save({ a: 2, b: { c: "y" } });
    expect(localStorage.getItem("k")).toBeNull();
    p.flush();
    const saved = JSON.parse(localStorage.getItem("k") as string);
    expect(saved).toEqual({ v: 1, data: { a: 2, b: { c: "y" } } });
  });

  it("防抖到期后自动落盘，且只写最后一次", () => {
    vi.useFakeTimers();
    const p = createPersisted<Sample>({
      key: "k",
      version: 1,
      defaults,
      debounceMs: 50,
    });
    p.save({ a: 2, b: { c: "y" } });
    p.save({ a: 3, b: { c: "z" } });
    vi.advanceTimersByTime(60);
    const saved = JSON.parse(localStorage.getItem("k") as string);
    expect(saved.data.a).toBe(3);
  });
});
