import { describe, it, expect, beforeEach } from "vitest";
import { createPinia, setActivePinia } from "pinia";

const SETTINGS_KEY = "midi-jar-settings";
const SCORE3D_KEY = "score3d-settings";
const METRONOME_KEY = "metronome-settings";

function readEnvelope(key: string): {
  v: number;
  data: Record<string, unknown>;
} {
  return JSON.parse(localStorage.getItem(key) as string);
}

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("settings store 迁移", () => {
  it("v1 裸对象：修正 zh-CN 与已删除字段，并升级到 v2 信封", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({
        general: { language: "zh-CN" },
        cursor: { transitionDuration: 300, outerColor: "#ff0000" },
      }),
    );
    const { useSettingsStore } = await import("@/stores/settings");
    const store = useSettingsStore();

    expect(store.settings.general.language).toBe("zh");
    expect("transitionDuration" in store.settings.cursor).toBe(false);
    // 用户显式设置的其它字段要保留
    expect(store.settings.cursor.outerColor).toBe("#ff0000");

    const envelope = readEnvelope(SETTINGS_KEY);
    expect(envelope.v).toBe(2);
    expect((envelope.data.general as { language: string }).language).toBe("zh");
  });

  it("全新安装：直接写入 v2 信封（不等待防抖）", async () => {
    const { useSettingsStore } = await import("@/stores/settings");
    useSettingsStore();
    const envelope = readEnvelope(SETTINGS_KEY);
    expect(envelope.v).toBe(2);
    expect(envelope.data).toHaveProperty("general");
  });

  it("已是 v2 信封时不再迁移，用户值原样保留", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ v: 2, data: { general: { language: "en" } } }),
    );
    const { useSettingsStore } = await import("@/stores/settings");
    const store = useSettingsStore();
    expect(store.settings.general.language).toBe("en");
  });

  it("未来版本（降级运行）回落默认值", async () => {
    localStorage.setItem(
      SETTINGS_KEY,
      JSON.stringify({ v: 99, data: { general: { language: "en" } } }),
    );
    const { useSettingsStore } = await import("@/stores/settings");
    const { defaultSettings } = await import("@/types");
    const store = useSettingsStore();
    // 未来版本不可解析，应整份回落默认值，而不是保留 v99 里的数据
    expect(store.settings.general).toEqual(defaultSettings.general);
  });
});

describe("score3d store 读取", () => {
  it("旧格式（裸 {backgroundColor}）可读", async () => {
    localStorage.setItem(
      SCORE3D_KEY,
      JSON.stringify({ backgroundColor: "#112233" }),
    );
    const { useScore3dStore } = await import("@/views/Score3D/stores/Score3D");
    expect(useScore3dStore().backgroundColor).toBe("#112233");
  });

  it("非法色值回落默认色", async () => {
    localStorage.setItem(
      SCORE3D_KEY,
      JSON.stringify({ backgroundColor: "red" }),
    );
    const { useScore3dStore } = await import("@/views/Score3D/stores/Score3D");
    expect(useScore3dStore().backgroundColor).toMatch(/^#/);
  });
});

describe("metronome store 读取", () => {
  it("旧格式 {version, params} 可读且做越界清洗", async () => {
    localStorage.setItem(
      METRONOME_KEY,
      JSON.stringify({ version: 1, params: { bpm: 9999, volume: 5 } }),
    );
    const { useMetronomeStore } =
      await import("@/views/Metronome/stores/Metronome");
    const params = useMetronomeStore().params;
    expect(params.bpm).toBeLessThan(9999);
    expect(params.volume).toBeLessThanOrEqual(1);
  });

  it("版本不符时回落默认参数（与旧实现一致）", async () => {
    localStorage.setItem(
      METRONOME_KEY,
      JSON.stringify({ version: 42, params: { bpm: 40 } }),
    );
    const { useMetronomeStore } =
      await import("@/views/Metronome/stores/Metronome");
    expect(useMetronomeStore().params.bpm).not.toBe(40);
  });
});

describe("waterfall store 旧版本键的生命周期", () => {
  const KEY = "waterfall-piano-settings";
  const VERSION_KEY = `${KEY}__version`;

  it("旧数据 + 兄弟键：首次加载不得删键（否则下次启动会误判重置）", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ keyboard: { customFrom: "C2" } }),
    );
    localStorage.setItem(VERSION_KEY, "6");
    const { useWaterfallPianoStore } =
      await import("@/views/WaterfallPiano/stores/WaterfallPiano");
    const store = useWaterfallPianoStore();
    expect(store.settings.keyboard.customFrom).toBe("C2");
    // 新信封还没落盘，兄弟键必须保留
    expect(localStorage.getItem(VERSION_KEY)).toBe("6");
  });

  it("新信封落盘后再次加载，兄弟键被清理", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ v: 6, data: { keyboard: { customFrom: "C2" } } }),
    );
    localStorage.setItem(VERSION_KEY, "6");
    const { useWaterfallPianoStore } =
      await import("@/views/WaterfallPiano/stores/WaterfallPiano");
    const store = useWaterfallPianoStore();
    expect(store.settings.keyboard.customFrom).toBe("C2");
    expect(localStorage.getItem(VERSION_KEY)).toBeNull();
  });
});

describe("scoreScroll store 旧格式兼容", () => {
  const KEY = "midi-jar-score-scroll-settings";

  it("旧信封 {version, settings} 且版本低于当前：照常接受（对齐旧实现）", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 0,
        settings: { display: { scrollSpeed: 42 } },
      }),
    );
    const { useScoreScrollStore } =
      await import("@/views/ScoreScroll/stores/ScoreScroll");
    const store = useScoreScrollStore();
    expect(
      (store.settings.display as unknown as { scrollSpeed?: number })
        .scrollSpeed,
    ).toBe(42);
  });

  it("已删除字段在读取时被清理", async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        version: 1,
        settings: { display: { snapPosition: 3 } },
      }),
    );
    const { useScoreScrollStore } =
      await import("@/views/ScoreScroll/stores/ScoreScroll");
    const store = useScoreScrollStore();
    expect("snapPosition" in store.settings.display).toBe(false);
  });
});
