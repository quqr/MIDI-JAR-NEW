import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const instances: {
    options: Record<string, unknown>;
    volume: { value: number };
    toDestination: ReturnType<typeof vi.fn>;
    triggerAttack: ReturnType<typeof vi.fn>;
    triggerRelease: ReturnType<typeof vi.fn>;
    triggerAttackRelease: ReturnType<typeof vi.fn>;
    releaseAll: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
  }[] = [];
  const state = {
    failCount: 0,
    contextState: "running" as "running" | "suspended" | "closed",
    currentTime: 10,
    start: vi.fn(),
  };
  return { instances, state };
});

vi.mock("tone", () => {
  class MockSampler {
    options: Record<string, unknown>;
    volume = { value: 0 };
    toDestination = vi.fn();
    triggerAttack = vi.fn();
    triggerRelease = vi.fn();
    triggerAttackRelease = vi.fn();
    releaseAll = vi.fn();
    dispose = vi.fn();
    constructor(options: Record<string, unknown>) {
      this.options = options;
      mocks.instances.push(this);
      if (mocks.state.failCount > 0) {
        mocks.state.failCount--;
        queueMicrotask(() => {
          (options.onerror as ((err: Error) => void) | undefined)?.(
            new Error("sample decode failed"),
          );
        });
      } else {
        queueMicrotask(() => {
          (options.onload as (() => void) | undefined)?.();
        });
      }
    }
  }
  return {
    Sampler: MockSampler,
    getContext: () => ({
      get state() {
        return mocks.state.contextState;
      },
      rawContext: {
        get currentTime() {
          return mocks.state.currentTime;
        },
      },
    }),
    start: mocks.state.start,
  };
});

import {
  PIANO_SAMPLE_URLS,
  disposePianoSampler,
  midiToNoteName,
  pianoAllNotesOff,
  pianoNoteOff,
  pianoNoteOn,
  pianoSamplerState,
  pianoScheduleNote,
  pianoStopScheduled,
  pianoSampleBaseUrl,
  preloadPianoSampler,
  velocityToGain,
} from "@/services/piano/pianoSampler";

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function lastInstance() {
  return mocks.instances[mocks.instances.length - 1]!;
}

beforeEach(() => {
  mocks.instances.length = 0;
  mocks.state.failCount = 0;
  mocks.state.contextState = "running";
  mocks.state.currentTime = 10;
  mocks.state.start.mockClear();
  mocks.state.start.mockImplementation(async () => {
    mocks.state.contextState = "running";
  });
});

afterEach(() => {
  disposePianoSampler();
  vi.useRealTimers();
});

describe("钢琴采样常量与映射", () => {
  it("样本清单覆盖 26 个音，每 3 个半音一个", () => {
    expect(Object.keys(PIANO_SAMPLE_URLS)).toHaveLength(26);
    expect(PIANO_SAMPLE_URLS.A1).toBe("A1.mp3");
    expect(PIANO_SAMPLE_URLS["D#2"]).toBe("Ds2.mp3");
    expect(PIANO_SAMPLE_URLS.C8).toBe("C8.mp3");
    expect(pianoSampleBaseUrl()).toContain("samples/piano/");
  });

  it("MIDI 音高转换为 Tone 可识别的音名", () => {
    expect(midiToNoteName(21)).toBe("A0");
    expect(midiToNoteName(60)).toBe("C4");
    expect(midiToNoteName(61)).toBe("C#4");
    expect(midiToNoteName(108)).toBe("C8");
  });

  it("力度映射为 0.3–1 的增益曲线", () => {
    expect(velocityToGain(0)).toBeCloseTo(0.3, 5);
    expect(velocityToGain(127)).toBeCloseTo(1, 5);
    expect(velocityToGain(64)).toBeCloseTo(0.3 + 0.7 * (64 / 127) ** 1.5, 5);
    expect(velocityToGain(100)).toBeGreaterThan(velocityToGain(40));
  });
});

describe("钢琴采样加载与播放", () => {
  it("预加载成功后状态就绪，并设置总增益与输出", async () => {
    expect(pianoSamplerState.status.value).toBe("idle");
    const pending = preloadPianoSampler();
    expect(pianoSamplerState.status.value).toBe("loading");
    await pending;
    expect(pianoSamplerState.status.value).toBe("ready");
    expect(mocks.instances).toHaveLength(1);
    const instance = lastInstance();
    expect(instance.options.baseUrl).toContain("samples/piano/");
    expect(instance.options.urls).toEqual(PIANO_SAMPLE_URLS);
    expect(instance.options.release).toBe(1);
    expect(instance.volume.value).toBe(-6);
    expect(instance.toDestination).toHaveBeenCalled();
  });

  it("首次加载失败会自动重试一次并成功", async () => {
    mocks.state.failCount = 1;
    await preloadPianoSampler();
    expect(mocks.instances).toHaveLength(2);
    expect(mocks.instances[0]!.dispose).toHaveBeenCalled();
    expect(pianoSamplerState.status.value).toBe("ready");
  });

  it("连续两次失败后标记 error，且不再继续加载", async () => {
    mocks.state.failCount = 2;
    await preloadPianoSampler();
    expect(mocks.instances).toHaveLength(2);
    expect(pianoSamplerState.status.value).toBe("error");
    expect(pianoSamplerState.error.value).toContain("sample decode failed");
    await preloadPianoSampler();
    expect(mocks.instances).toHaveLength(2);
    pianoNoteOn(60, 100);
    expect(lastInstance().triggerAttack).not.toHaveBeenCalled();
  });

  it("就绪后 noteOn / noteOff / 全部停止按力度与音名触发", async () => {
    await preloadPianoSampler();
    const instance = lastInstance();
    pianoNoteOn(60, 127);
    expect(instance.triggerAttack).toHaveBeenCalledWith("C4", undefined, 1);
    pianoNoteOff(60);
    expect(instance.triggerRelease).toHaveBeenCalledWith("C4");
    pianoAllNotesOff();
    expect(instance.releaseAll).toHaveBeenCalled();
  });

  it("AudioContext 未启动时先启动再补发挂起的音符", async () => {
    await preloadPianoSampler();
    mocks.state.contextState = "suspended";
    const instance = lastInstance();
    pianoNoteOn(64, 127);
    expect(instance.triggerAttack).not.toHaveBeenCalled();
    expect(mocks.state.start).toHaveBeenCalled();
    await flushMicrotasks();
    expect(instance.triggerAttack).toHaveBeenCalledWith("E4", undefined, 1);
  });

  it("挂起期间收到 noteOff 的键不再补发", async () => {
    await preloadPianoSampler();
    mocks.state.contextState = "suspended";
    const instance = lastInstance();
    pianoNoteOn(64, 127);
    pianoNoteOff(64);
    await flushMicrotasks();
    expect(instance.triggerAttack).not.toHaveBeenCalled();
  });

  it("dispose 释放采样器并回到 idle", async () => {
    await preloadPianoSampler();
    const instance = lastInstance();
    disposePianoSampler();
    expect(instance.releaseAll).toHaveBeenCalled();
    expect(instance.dispose).toHaveBeenCalled();
    expect(pianoSamplerState.status.value).toBe("idle");
  });
});

describe("钢琴采样 lookahead 排程", () => {
  it("按 AudioContext 绝对时间提前排程并在取消时释放", async () => {
    vi.useFakeTimers();
    await preloadPianoSampler();
    const instance = lastInstance();
    pianoScheduleNote(60, 127, 10.2, 0.5, "note-1");
    vi.advanceTimersByTime(100);
    expect(instance.triggerAttackRelease).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(instance.triggerAttackRelease).toHaveBeenCalledWith(
      "C4",
      0.5,
      10.2,
      1,
    );
    pianoStopScheduled("note-1");
    expect(instance.triggerRelease).toHaveBeenCalledWith("C4");
  });

  it("触发前取消不会发声", async () => {
    vi.useFakeTimers();
    await preloadPianoSampler();
    const instance = lastInstance();
    pianoScheduleNote(67, 100, 10.5, 0.5, "note-2");
    vi.advanceTimersByTime(100);
    pianoStopScheduled("note-2");
    vi.advanceTimersByTime(1000);
    expect(instance.triggerAttackRelease).not.toHaveBeenCalled();
    expect(instance.triggerRelease).not.toHaveBeenCalled();
  });

  it("同 stopId 重新排程时覆盖旧音符", async () => {
    vi.useFakeTimers();
    await preloadPianoSampler();
    const instance = lastInstance();
    pianoScheduleNote(60, 127, 10.2, 0.5, "same");
    pianoScheduleNote(62, 127, 10.2, 0.5, "same");
    vi.advanceTimersByTime(200);
    expect(instance.triggerAttackRelease).toHaveBeenCalledTimes(1);
    expect(instance.triggerAttackRelease).toHaveBeenCalledWith(
      "D4",
      0.5,
      10.2,
      1,
    );
  });

  it("无时长音符使用 triggerAttack", async () => {
    vi.useFakeTimers();
    await preloadPianoSampler();
    const instance = lastInstance();
    pianoScheduleNote(72, 127, 10, 0);
    expect(instance.triggerAttack).toHaveBeenCalledWith("C5", 10, 1);
  });

  it("未就绪时直接丢弃排程", () => {
    pianoScheduleNote(60, 100, 10, 0.5, "early");
    expect(mocks.instances).toHaveLength(0);
  });
});
