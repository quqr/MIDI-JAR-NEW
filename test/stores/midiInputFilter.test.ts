import { beforeEach, describe, expect, it } from "vitest";
import { setActivePinia, createPinia } from "pinia";
import { nextTick } from "vue";
import {
  DEFAULT_MIDI_INPUT_FILTER,
  MIDI_INPUT_FILTER_STORAGE_KEY,
  matchesMidiInputFilter,
  useMidiInputFilterStore,
} from "@/stores/midiInputFilter";
import {
  flushSettings,
  getDefaultSetting,
  getSetting,
  isSettingModified,
  resetSettingField,
  setSetting,
} from "@/settings/service";

beforeEach(() => {
  flushSettings();
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("MIDI 输入过滤器", () => {
  it("按设备名与通道匹配消息，系统消息不受通道过滤影响", () => {
    expect(
      matchesMidiInputFilter(DEFAULT_MIDI_INPUT_FILTER, [0x90, 60, 100], "A"),
    ).toBe(true);
    expect(
      matchesMidiInputFilter(
        { device: "Keyboard", channel: "all" },
        [0x90, 60, 100],
        "Other",
      ),
    ).toBe(false);
    expect(
      matchesMidiInputFilter(
        { device: "all", channel: 1 },
        [0x90, 60, 100],
        "Any",
      ),
    ).toBe(true);
    // 通道 2 的 Note On：0x91
    expect(
      matchesMidiInputFilter(
        { device: "all", channel: 1 },
        [0x91, 60, 100],
        "A",
      ),
    ).toBe(false);
    expect(
      matchesMidiInputFilter(
        { device: "all", channel: 2 },
        [0x91, 60, 100],
        "A",
      ),
    ).toBe(true);
    // 时钟等系统消息没有通道，通道过滤时仍然放行
    expect(
      matchesMidiInputFilter({ device: "all", channel: 5 }, [0xf8], "A"),
    ).toBe(true);
  });

  it("设置服务可读写并重置 MIDI 输入过滤领域", async () => {
    expect(getDefaultSetting("midiInput")).toEqual({
      device: "all",
      channel: "all",
    });
    setSetting("midiInput", { device: "Keyboard", channel: 5 });
    expect(getSetting("midiInput.device")).toBe("Keyboard");
    expect(getSetting("midiInput.channel")).toBe(5);
    expect(useMidiInputFilterStore().filter).toEqual({
      device: "Keyboard",
      channel: 5,
    });
    expect(isSettingModified("midiInput")).toBe(true);
    resetSettingField("midiInput");
    expect(getSetting("midiInput")).toEqual({
      device: "all",
      channel: "all",
    });
    expect(isSettingModified("midiInput")).toBe(false);
    await nextTick();
    flushSettings();
    expect(localStorage.getItem(MIDI_INPUT_FILTER_STORAGE_KEY)).toBeTruthy();
  });

  it("无效通道回落为全部通道，保留有效设备名", () => {
    localStorage.setItem(
      MIDI_INPUT_FILTER_STORAGE_KEY,
      JSON.stringify({ v: 1, data: { device: "Keys", channel: 99 } }),
    );
    setActivePinia(createPinia());
    const store = useMidiInputFilterStore();
    expect(store.filter).toEqual({ device: "Keys", channel: "all" });
  });
});
