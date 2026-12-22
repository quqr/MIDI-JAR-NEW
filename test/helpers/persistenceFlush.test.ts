import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPersisted,
  flushAllPersisted,
  resetFlushRegistryForTest,
} from "@/helpers/persist";
import {
  TAURI_BEFORE_QUIT_EVENT,
  installPersistenceFlush,
} from "@/helpers/persistenceLifecycle";

interface Sample {
  a: number;
}

const defaults = (): Sample => ({ a: 1 });

function storedA(key: string): number | undefined {
  const raw = localStorage.getItem(key);
  if (!raw) return undefined;
  return (JSON.parse(raw) as { data: { a: number } }).data.a;
}

beforeEach(() => {
  localStorage.clear();
  resetFlushRegistryForTest();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  resetFlushRegistryForTest();
});

describe("统一 flush 生命周期", () => {
  it("flushAllPersisted 立即落盘所有待写键", () => {
    const a = createPersisted<Sample>({
      key: "flush-a",
      version: 1,
      defaults,
      debounceMs: 500,
    });
    const b = createPersisted<Sample>({
      key: "flush-b",
      version: 1,
      defaults,
      debounceMs: 500,
    });
    a.save({ a: 2 });
    b.save({ a: 3 });
    expect(storedA("flush-a")).toBeUndefined();
    flushAllPersisted();
    expect(storedA("flush-a")).toBe(2);
    expect(storedA("flush-b")).toBe(3);
  });

  it("visibilitychange 仅 hidden 时 flush，pagehide 与 beforeunload 也触发 flush", () => {
    const p = createPersisted<Sample>({
      key: "flush-life",
      version: 1,
      defaults,
      debounceMs: 500,
    });
    const uninstall = installPersistenceFlush();
    p.save({ a: 4 });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(storedA("flush-life")).toBeUndefined();

    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "hidden",
    });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(storedA("flush-life")).toBe(4);

    p.save({ a: 5 });
    window.dispatchEvent(new Event("pagehide"));
    expect(storedA("flush-life")).toBe(5);

    p.save({ a: 6 });
    window.dispatchEvent(new Event("beforeunload"));
    expect(storedA("flush-life")).toBe(6);
    uninstall();
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
  });

  it("卸载后不再响应生命周期事件", () => {
    const p = createPersisted<Sample>({
      key: "flush-off",
      version: 1,
      defaults,
      debounceMs: 500,
    });
    const uninstall = installPersistenceFlush();
    uninstall();
    p.save({ a: 7 });
    window.dispatchEvent(new Event("pagehide"));
    expect(storedA("flush-off")).toBeUndefined();
  });

  it("Tauri 环境下监听 app:on-before-quit 并 flush", () => {
    const handlers = new Map<string, () => void>();
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    window.tauriAPI = {
      on: (channel: string, cb: (data?: unknown) => void) => {
        handlers.set(channel, cb);
      },
    } as unknown as typeof window.tauriAPI;
    const p = createPersisted<Sample>({
      key: "flush-tauri",
      version: 1,
      defaults,
      debounceMs: 500,
    });
    const uninstall = installPersistenceFlush();
    expect(handlers.has(TAURI_BEFORE_QUIT_EVENT)).toBe(true);
    p.save({ a: 8 });
    handlers.get(TAURI_BEFORE_QUIT_EVENT)!();
    expect(storedA("flush-tauri")).toBe(8);
    uninstall();
    Reflect.deleteProperty(window, "tauriAPI");
  });
});
