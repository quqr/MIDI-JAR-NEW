import { beforeEach, describe, expect, it, vi } from "vitest";
import type { VideoExportHandle } from "@/utils/video/encodePipeline";
import type { WaterfallPianoSettings } from "@/views/WaterfallPiano/types";

const mocks = vi.hoisted(() => ({
  createWaterfallVideoSession: vi.fn(),
  saveFile: vi.fn(),
}));

vi.hoisted(() => {
  globalThis.VideoEncoder = class {} as unknown as typeof VideoEncoder;
  globalThis.VideoFrame = class {} as unknown as typeof VideoFrame;
});

vi.mock("@/composables/useFilePicker", () => ({
  useFilePicker: () => ({
    openFile: vi.fn(),
    saveFile: mocks.saveFile,
  }),
}));

vi.mock("@/views/WaterfallPiano/videoExport/waterfallVideoRenderer", () => ({
  createWaterfallVideoSession: mocks.createWaterfallVideoSession,
}));

import i18n from "@/locales/i18n";
import { clearToasts, useToast } from "@/composables/useToast";

function lastToast() {
  const toasts = useToast().toasts.value;
  return toasts[toasts.length - 1];
}
import { useWaterfallVideoExport } from "@/views/WaterfallPiano/composables/useWaterfallVideoExport";

function makeHandle(start: () => Promise<Blob>): VideoExportHandle {
  return {
    start: vi.fn(start),
    cancel: vi.fn(),
    onProgress: vi.fn(),
    onHardware: vi.fn(),
  };
}

function source(overrides: Record<string, unknown> = {}) {
  return {
    notes: [{ midi: 60, velocity: 80, time: 0, duration: 1 }],
    durationSec: 5,
    fileName: "demo.mid",
    settings: {} as WaterfallPianoSettings,
    aspectRatio: 16 / 9,
    ...overrides,
  } as Parameters<
    ReturnType<typeof useWaterfallVideoExport>["bindExportSource"]
  >[0] extends () => infer R
    ? NonNullable<R>
    : never;
}

function prepareValid(api: ReturnType<typeof useWaterfallVideoExport>) {
  api.setContentAvailable(true);
  api.codecSupport.value = { avc: true, hevc: false, av1: true };
  api.bindExportSource(() => source());
}

beforeEach(() => {
  i18n.global.locale.value = "zh";
  clearToasts();
  mocks.createWaterfallVideoSession.mockReset();
  mocks.saveFile.mockReset();
  const api = useWaterfallVideoExport();
  api.codec.value = "avc";
  api.isExporting.value = false;
  api.progress.value = 0;
  api.error.value = null;
  api.done.value = false;
  api.savedFile.value = null;
  api.lastBlock.value = null;
  api.setContentAvailable(false);
  api.bindExportSource(() => null);
  api.bindExportSuspender(null);
});

describe("Waterfall 视频导出预检查与反馈", () => {
  it("没有 MIDI 内容时给出明确原因且不创建渲染会话", async () => {
    const api = useWaterfallVideoExport();
    api.setContentAvailable(true);
    api.codecSupport.value = { avc: true };
    api.bindExportSource(() => null);
    await api.startExport();
    expect(api.isExporting.value).toBe(false);
    expect(api.lastBlock.value?.code).toBe("empty-content");
    expect(api.error.value).toContain("请先在 MIDI 面板加载 MIDI 文件");
    expect(lastToast()?.type).toBe("error");
    expect(mocks.createWaterfallVideoSession).not.toHaveBeenCalled();
  });

  it("编码不支持时给出可选编码", async () => {
    const api = useWaterfallVideoExport();
    prepareValid(api);
    api.codec.value = "hevc";
    await api.startExport();
    expect(api.lastBlock.value).toEqual({
      code: "codec-unsupported",
      codec: "hevc",
      supportedCodecs: ["avc", "av1"],
    });
    expect(api.error.value).toBe("编码 H.265 不可用，可改用：H.264 / AV1");
    expect(mocks.createWaterfallVideoSession).not.toHaveBeenCalled();
  });

  it("成功后提示包含文件名/路径", async () => {
    const api = useWaterfallVideoExport();
    prepareValid(api);
    const handle = makeHandle(() => Promise.resolve(new Blob(["video"])));
    const dispose = vi.fn(async () => {});
    mocks.createWaterfallVideoSession.mockReturnValue({
      handle,
      init: vi.fn(async () => {}),
      dispose,
    });
    mocks.saveFile.mockResolvedValue("/home/user/demo_20261222_101010.mp4");
    await api.startExport();
    expect(api.isExporting.value).toBe(false);
    expect(api.done.value).toBe(true);
    expect(api.savedFile.value).toBe("/home/user/demo_20261222_101010.mp4");
    expect(dispose).toHaveBeenCalledTimes(1);
    const [fileName] = mocks.saveFile.mock.calls[0]!;
    expect(fileName).toMatch(/^demo_\d{8}_\d{6}\.mp4$/);
    const toast = lastToast()!;
    expect(toast.type).toBe("success");
    expect(toast.message).toContain("/home/user/demo_20261222_101010.mp4");
  });

  it("初始化阶段取消也能恢复 UI 并提示已取消", async () => {
    const api = useWaterfallVideoExport();
    prepareValid(api);
    const suspender = { suspend: vi.fn(), resume: vi.fn() };
    api.bindExportSuspender(suspender);
    let resolveInit: (() => void) | null = null;
    const handle = makeHandle(() => Promise.resolve(new Blob(["video"])));
    const dispose = vi.fn(async () => {});
    mocks.createWaterfallVideoSession.mockReturnValue({
      handle,
      init: () =>
        new Promise<void>((resolve) => {
          resolveInit = resolve;
        }),
      dispose,
    });
    const running = api.startExport();
    await vi.waitFor(() => expect(resolveInit).not.toBeNull());
    expect(api.isExporting.value).toBe(true);
    api.cancel();
    resolveInit!();
    await running;
    expect(api.isExporting.value).toBe(false);
    expect(api.progress.value).toBe(0);
    expect(api.error.value).toBeNull();
    expect(api.done.value).toBe(false);
    expect(handle.start).not.toHaveBeenCalled();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(suspender.resume).toHaveBeenCalledTimes(1);
    expect(lastToast()?.message).toBe("已取消导出");
  });
});
