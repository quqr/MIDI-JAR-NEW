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
const samplerState = pianoSampler.pianoSamplerState as unknown as {
  status: { value: string };
  error: { value: string | null };
};

function setToneSourceStorage(value: unknown): void {
  localStorage.setItem("midi-jar-tone-source", JSON.stringify(value));
}

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
  vi.clearAllMocks();
  samplerState.status.value = "idle";
  samplerState.error.value = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("音源持久化迁移", () => {
  it("无存储时默认使用钢琴采样", () => {
    const store = useVstStore();
    expect(store.toneSource).toBe("piano");
    expect(store.canSound).toBe(true);
  });

  it("旧默认值 none 迁移为钢琴采样", () => {
    setToneSourceStorage({ toneSource: "none", soundEnabled: true });
    const store = useVstStore();
    expect(store.toneSource).toBe("piano");
  });

  it("保留已选择的 vst 与 piano", () => {
    setToneSourceStorage({ toneSource: "vst", soundEnabled: true });
    expect(useVstStore().toneSource).toBe("vst");
    setActivePinia(createPinia());
    setToneSourceStorage({ toneSource: "piano", soundEnabled: true });
    expect(useVstStore().toneSource).toBe("piano");
  });

  it("读取旧版裸字符串存储", () => {
    setToneSourceStorage("vst");
    expect(useVstStore().toneSource).toBe("vst");
  });

  it("从旧 sampler store 迁移并清理遗留键", () => {
    localStorage.setItem(
      "midi-jar-sampler-state",
      JSON.stringify({ toneSource: "vst", soundEnabled: false }),
    );
    const store = useVstStore();
    expect(store.toneSource).toBe("vst");
    expect(store.soundEnabled).toBe(false);
    expect(localStorage.getItem("midi-jar-sampler-state")).toBeNull();
  });

  it("旧 sampler 音源回落到钢琴采样", () => {
    localStorage.setItem(
      "midi-jar-sampler-state",
      JSON.stringify({ toneSource: "sampler", soundEnabled: true }),
    );
    expect(useVstStore().toneSource).toBe("piano");
  });

  it("切换音源时写入新的对象结构", async () => {
    const store = useVstStore();
    await store.setToneSource("none");
    await nextTick();
    expect(
      JSON.parse(localStorage.getItem("midi-jar-tone-source") ?? "{}"),
    ).toEqual({ toneSource: "none", soundEnabled: true });
  });
});

describe("canSound 与统一发声门面", () => {
  it("钢琴音源状态决定 canSound", () => {
    const store = useVstStore();
    expect(store.canSound).toBe(true);
    samplerState.status.value = "error";
    expect(store.canSound).toBe(false);
    store.toneSource = "none";
    expect(store.canSound).toBe(false);
  });

  it("VST 音源需要插件运行中才可发声", () => {
    const store = useVstStore();
    store.toneSource = "vst";
    expect(store.canSound).toBe(false);
    store.status = { state: "running", message: null };
    expect(store.canSound).toBe(true);
  });

  it("钢琴音源下 noteOn / noteOff / 排程 / 停止都路由到采样服务", () => {
    const store = useVstStore();
    store.toneSource = "piano";
    const audio = useVstAudio();
    audio.noteOn(60, 80);
    expect(samplerMock.pianoNoteOn).toHaveBeenCalledWith(60, 80);
    audio.noteOff(60);
    expect(samplerMock.pianoNoteOff).toHaveBeenCalledWith(60);
    audio.scheduleNoteEvent({
      note: 60,
      velocity: 100,
      time: 5,
      duration: 1,
      stopId: "s1",
    });
    expect(samplerMock.pianoScheduleNote).toHaveBeenCalledWith(
      60,
      100,
      5,
      1,
      "s1",
    );
    audio.stopByStopId("s1");
    expect(samplerMock.pianoStopScheduled).toHaveBeenCalledWith("s1");
    audio.stopAllNotes();
    expect(samplerMock.pianoAllNotesOff).toHaveBeenCalled();
  });

  it("采样器失败后发声请求被忽略", () => {
    const store = useVstStore();
    store.toneSource = "piano";
    samplerState.status.value = "error";
    const audio = useVstAudio();
    audio.noteOn(60, 100);
    expect(samplerMock.pianoNoteOn).not.toHaveBeenCalled();
  });

  it("VST 音源下仍通过 MIDI 桥发声", () => {
    const store = useVstStore();
    store.toneSource = "vst";
    store.status = { state: "running", message: null };
    const sendMidi = vi.spyOn(store, "sendMidi").mockResolvedValue(undefined);
    const audio = useVstAudio();
    audio.noteOn(60, 100);
    expect(sendMidi).toHaveBeenCalledWith([0x90, 60, 100]);
    expect(samplerMock.pianoNoteOn).not.toHaveBeenCalled();
    audio.noteOff(60);
    expect(sendMidi).toHaveBeenCalledWith([0x90, 60, 0]);
  });
});
