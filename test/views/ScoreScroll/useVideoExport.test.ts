import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import type { VideoExportHandle } from "@/utils/video/encodePipeline";

const mocks = vi.hoisted(() => ({
  renderScoreVideo: vi.fn(),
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

vi.mock("@/views/ScoreScroll/utils/videoEncoder", () => ({
  renderScoreVideo: mocks.renderScoreVideo,
}));

import i18n from "@/locales/i18n";
import { clearToasts, useToast } from "@/composables/useToast";

function lastToast() {
  const toasts = useToast().toasts.value;
  return toasts[toasts.length - 1];
}
import { useVideoExport } from "@/views/ScoreScroll/composables/useVideoExport";
import VideoExportPanel from "@/views/ScoreScroll/components/VideoExportPanel.vue";

function makeHandle(
  start: () => Promise<Blob>,
  onCancel?: () => void,
): VideoExportHandle {
  return {
    start: vi.fn(start),
    cancel: vi.fn(() => onCancel?.()),
    onProgress: vi.fn(),
    onHardware: vi.fn(),
  };
}

function baseParams(overrides: Record<string, unknown> = {}) {
  return {
    primitives: { items: [{}] },
    beatXMap: [],
    tempoMap: [],
    contentHeightPx: 100,
    durationSec: 10,
    frameInputs: {},
    ...overrides,
  } as unknown as Parameters<ReturnType<typeof useVideoExport>["run"]>[0];
}

function prepareValid(api: ReturnType<typeof useVideoExport>) {
  api.setContentAvailable(true);
  api.initCamera(100);
  api.codecSupport.value = { avc: true, hevc: false, av1: true };
}

beforeEach(() => {
  i18n.global.locale.value = "zh";
  clearToasts();
  mocks.renderScoreVideo.mockReset();
  mocks.saveFile.mockReset();
  const api = useVideoExport();
  api.codec.value = "avc";
  api.isExporting.value = false;
  api.progress.value = 0;
  api.error.value = null;
  api.done.value = false;
  api.savedFile.value = null;
  api.lastBlock.value = null;
  api.setContentAvailable(false);
  api.cameraWidth.value = 0;
  api.cameraHeight.value = 0;
  api.cameraCenterY.value = 50;
  api.bindExportSuspender(null);
});

describe("ScoreScroll 视频导出预检查与反馈", () => {
  it("无内容时点击导出给出明确原因且不启动编码", async () => {
    const api = useVideoExport();
    api.setContentAvailable(true);
    api.initCamera(100);
    api.codecSupport.value = { avc: true };
    await api.run(baseParams({ primitives: { items: [] } }));
    expect(api.isExporting.value).toBe(false);
    expect(api.lastBlock.value?.code).toBe("empty-content");
    expect(api.error.value).toContain("请先在 MIDI 面板加载 MIDI 文件");
    expect(lastToast()?.type).toBe("error");
    expect(mocks.renderScoreVideo).not.toHaveBeenCalled();
  });

  it("编码不支持时返回可选编码并附在提示文案里", async () => {
    const api = useVideoExport();
    prepareValid(api);
    api.codec.value = "hevc";
    await api.run(baseParams());
    expect(api.lastBlock.value).toEqual({
      code: "codec-unsupported",
      codec: "hevc",
      supportedCodecs: ["avc", "av1"],
    });
    expect(api.error.value).toBe("编码 H.265 不可用，可改用：H.264 / AV1");
    expect(lastToast()?.message).toContain("H.264 / AV1");
    expect(mocks.renderScoreVideo).not.toHaveBeenCalled();
  });

  it("相机取景框无效时阻止导出", async () => {
    const api = useVideoExport();
    api.setContentAvailable(true);
    api.codecSupport.value = { avc: true };
    await api.run(baseParams());
    expect(api.lastBlock.value?.code).toBe("camera-invalid");
    expect(api.error.value).toContain("相机取景框无效");
    expect(mocks.renderScoreVideo).not.toHaveBeenCalled();
  });

  it("成功后提示包含文件名/路径并结束导出状态", async () => {
    const api = useVideoExport();
    prepareValid(api);
    const suspender = { suspend: vi.fn(), resume: vi.fn() };
    api.bindExportSuspender(suspender);
    mocks.renderScoreVideo.mockReturnValue(
      makeHandle(() => Promise.resolve(new Blob(["video"]))),
    );
    mocks.saveFile.mockResolvedValue("C:\\exports\\score_20261222_101010.mp4");
    await api.run(baseParams());
    expect(api.isExporting.value).toBe(false);
    expect(api.done.value).toBe(true);
    expect(api.error.value).toBeNull();
    expect(api.savedFile.value).toBe("C:\\exports\\score_20261222_101010.mp4");
    expect(suspender.suspend).toHaveBeenCalledTimes(1);
    expect(suspender.resume).toHaveBeenCalledTimes(1);
    const [fileName, , mime] = mocks.saveFile.mock.calls[0]!;
    expect(fileName).toMatch(/^score_\d{8}_\d{6}\.mp4$/);
    expect(mime).toBe("video/mp4");
    const toast = lastToast()!;
    expect(toast.type).toBe("success");
    expect(toast.message).toContain("C:\\exports\\score_20261222_101010.mp4");
    expect(api.done.value).toBe(true);
  });

  it("取消后 UI 状态恢复且提示已取消", async () => {
    const api = useVideoExport();
    prepareValid(api);
    const suspender = { suspend: vi.fn(), resume: vi.fn() };
    api.bindExportSuspender(suspender);
    let rejectStart: ((error: Error) => void) | null = null;
    const handle = makeHandle(
      () =>
        new Promise<Blob>((_resolve, reject) => {
          rejectStart = reject;
        }),
      () => rejectStart?.(new Error("已取消导出")),
    );
    mocks.renderScoreVideo.mockReturnValue(handle);
    const running = api.run(baseParams());
    await vi.waitFor(() => expect(handle.start).toHaveBeenCalled());
    expect(api.isExporting.value).toBe(true);
    api.cancel();
    await running;
    expect(api.isExporting.value).toBe(false);
    expect(api.progress.value).toBe(0);
    expect(api.error.value).toBeNull();
    expect(api.done.value).toBe(false);
    expect(mocks.saveFile).not.toHaveBeenCalled();
    expect(suspender.resume).toHaveBeenCalledTimes(1);
    const toast = lastToast()!;
    expect(toast.type).toBe("info");
    expect(toast.message).toBe("已取消导出");
  });

  it("导出期间再次触发被拒绝，不创建第二个编码任务", async () => {
    const api = useVideoExport();
    prepareValid(api);
    let rejectStart: ((error: Error) => void) | null = null;
    const handle = makeHandle(
      () =>
        new Promise<Blob>((_resolve, reject) => {
          rejectStart = reject;
        }),
      () => rejectStart?.(new Error("已取消导出")),
    );
    mocks.renderScoreVideo.mockReturnValue(handle);
    const first = api.run(baseParams());
    await vi.waitFor(() => expect(handle.start).toHaveBeenCalled());
    await api.run(baseParams());
    expect(mocks.renderScoreVideo).toHaveBeenCalledTimes(1);
    expect(api.lastBlock.value?.code).toBe("already-exporting");
    expect(lastToast()?.message).toBe("导出期间无法进行其他操作");
    api.cancel();
    await first;
  });

  it("面板在编码不可用时列出可选编码并可一键切换", async () => {
    const api = useVideoExport();
    api.codecSupport.value = { avc: true, av1: true };
    api.codec.value = "hevc";
    api.error.value = "编码 H.265 不可用，可改用：H.264 / AV1";
    api.lastBlock.value = {
      code: "codec-unsupported",
      codec: "hevc",
      supportedCodecs: ["avc", "av1"],
    };
    const wrapper = mount(VideoExportPanel, {
      global: { plugins: [i18n] },
    });
    await nextTick();
    const group = wrapper.find('[role="group"]');
    expect(group.exists()).toBe(true);
    expect(group.attributes("aria-label")).toBe("可用编码");
    const buttons = group.findAll("button");
    expect(buttons.map((b) => b.text())).toEqual(["H.264", "AV1"]);
    await buttons[0]!.trigger("click");
    await nextTick();
    expect(api.codec.value).toBe("avc");
    expect(api.lastBlock.value).toBeNull();
    expect(api.error.value).toBeNull();
    expect(wrapper.find('[role="group"]').exists()).toBe(false);
    wrapper.unmount();
  });
});
