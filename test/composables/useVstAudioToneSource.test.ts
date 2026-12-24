import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { nextTick } from "vue";
import { useVstStore } from "@/stores/vst";
import * as pianoSampler from "@/services/piano/pianoSampler";
import { useVstAudio } from "@/composables/useVstAudio";

vi.mock("@/services/piano/pianoSampler", async () => {
  const { ref } = await import("vue");
  return {
    pianoSamplerState: {
      status: ref("idle"),
      error: ref<string | null>(null),
    },
    getPianoSamplerStatus: vi.fn(() => "idle"),
    getPianoAudioNow: vi.fn(() => null),
    ensurePianoContextRunning: vi.fn(async () => true),
    preloadPianoSampler: vi.fn(async () => {}),
    pianoNoteOn: vi.fn(),
    pianoNoteOff: vi.fn(),
    pianoAllNotesOff: vi.fn(),
    pianoScheduleNote: vi.fn(),
    pianoStopScheduled: vi.fn(),
    disposePianoSampler: vi.fn(),
  };
});

const samplerMock = vi.mocked(pianoSampler);

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
  vi.clearAllMocks();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe("音源切换监听", () => {
  it("按音源切换停音、释放、预加载与延迟卸载", async () => {
    const store = useVstStore();
    const audio = useVstAudio();
    audio.installToneSourceWatcher();

    // 默认钢琴音源在空闲时预加载
    expect(samplerMock.preloadPianoSampler).not.toHaveBeenCalled();
    vi.advanceTimersByTime(0);
    expect(samplerMock.preloadPianoSampler).toHaveBeenCalledTimes(1);

    // 离开钢琴：停音并释放采样器
    store.toneSource = "none";
    await nextTick();
    expect(samplerMock.pianoAllNotesOff).toHaveBeenCalled();
    expect(samplerMock.disposePianoSampler).toHaveBeenCalledTimes(1);

    // 切到 VST
    store.toneSource = "vst";
    store.status = { state: "running", message: null };
    await nextTick();
    samplerMock.preloadPianoSampler.mockClear();

    // 切离 VST：发送全部音符关闭，延迟卸载插件；同时切回钢琴会预加载
    const sendMidi = vi.spyOn(store, "sendMidi").mockResolvedValue(undefined);
    const unload = vi.spyOn(store, "unload").mockResolvedValue(undefined);
    store.toneSource = "piano";
    await nextTick();
    expect(sendMidi).toHaveBeenCalledWith([0xb0, 123, 0]);
    expect(samplerMock.preloadPianoSampler).toHaveBeenCalledTimes(1);
    expect(unload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(30_000);
    expect(unload).toHaveBeenCalledTimes(1);

    // 再次离开钢琴
    store.toneSource = "none";
    await nextTick();
    expect(samplerMock.disposePianoSampler).toHaveBeenCalledTimes(2);
  });
});
