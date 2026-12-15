import { beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { SATB_PPQ as PPQ } from "@/domain/satb/model/constants";
import { spellMidi } from "@/domain/satb/model/pitch";

const SESSION_KEY = "midi-jar-satb-session";

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

function note(id: string, startTick: number) {
  return {
    id,
    startTick,
    durationTicks: PPQ,
    pitch: spellMidi(60),
    velocity: 88,
    locked: false,
    spellingSource: "manual" as const,
  };
}

describe("SATB 会话 store", () => {
  it("首次使用写入信封，并保存命令产生的新会话", async () => {
    const { useSatbSessionStore } = await import("@/stores/satbSession");
    const store = useSatbSessionStore();

    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) as string);
    expect(stored.v).toBe(1);
    expect(stored.data.tracks).toHaveLength(4);

    const ok = store.dispatch({
      type: "note.add",
      trackId: "soprano",
      note: note("n1", 0),
    });
    expect(ok).toBe(true);
    expect(store.session.tracks[0].notes).toHaveLength(1);
    store.flush();
    const after = JSON.parse(localStorage.getItem(SESSION_KEY) as string);
    expect(after.data.tracks[0].notes).toHaveLength(1);
    // 冷启动时首次动态导入 + jsdom 初始化可能超过默认 5s（全量并行时更明显）。
  }, 20_000);

  it("撤销与重做在会话帧之间切换，失败命令不进入历史", async () => {
    const { useSatbSessionStore } = await import("@/stores/satbSession");
    const store = useSatbSessionStore();

    store.dispatch({
      type: "note.add",
      trackId: "soprano",
      note: note("n1", 0),
    });
    expect(store.canUndo).toBe(true);

    const failed = store.dispatch({
      type: "note.add",
      trackId: "soprano",
      note: note("n2", 0),
    });
    expect(failed).toBe(false);
    expect(store.lastError?.code).toBe("overlap");
    expect(store.session.tracks[0].notes).toHaveLength(1);

    expect(store.undo()).toBe(true);
    expect(store.session.tracks[0].notes).toHaveLength(0);
    expect(store.canRedo).toBe(true);
    expect(store.redo()).toBe(true);
    expect(store.session.tracks[0].notes).toHaveLength(1);
  });

  it("磁盘上的非法会话回落默认值", async () => {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ v: 1, data: { schema: 1, lengthTicks: 0, tracks: [] } }),
    );
    const { useSatbSessionStore } = await import("@/stores/satbSession");
    const store = useSatbSessionStore();
    expect(store.session.lengthTicks).toBeGreaterThan(0);
    expect(store.session.tracks).toHaveLength(4);
  });

  it("替换会话拒绝结构非法的输入", async () => {
    const { useSatbSessionStore } = await import("@/stores/satbSession");
    const store = useSatbSessionStore();
    const before = store.session;
    store.replaceSession({ ...before, lengthTicks: -1 });
    expect(store.session).toBe(before);
    expect(store.lastError?.code).toBe("invalid-params");
  });
});
