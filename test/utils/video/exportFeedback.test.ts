import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/locales/i18n";
import { clearToasts, useToast } from "@/composables/useToast";
import {
  notifyExportBlocked,
  notifyExportCanceled,
  notifyExportFailed,
  notifyExportSucceeded,
  videoExportBlockMessage,
} from "@/utils/video/exportFeedback";

beforeEach(() => {
  i18n.global.locale.value = "zh";
  clearToasts();
  vi.useRealTimers();
});

describe("导出反馈文案与 Toast 薄封装", () => {
  it("各阻断原因都有明确文案", () => {
    expect(videoExportBlockMessage({ code: "already-exporting" })).toBe(
      "导出期间无法进行其他操作",
    );
    expect(videoExportBlockMessage({ code: "empty-content" })).toContain(
      "请先在 MIDI 面板加载 MIDI 文件",
    );
    expect(videoExportBlockMessage({ code: "zero-duration" })).toContain(
      "时长为 0",
    );
    expect(
      videoExportBlockMessage({ code: "webcodecs-unsupported" }),
    ).toContain("不支持离线视频编码");
    expect(videoExportBlockMessage({ code: "camera-invalid" })).toContain(
      "相机取景框无效",
    );
    expect(
      videoExportBlockMessage({
        code: "codec-unsupported",
        codec: "hevc",
        supportedCodecs: ["avc", "av1"],
      }),
    ).toBe("编码 H.265 不可用，可改用：H.264 / AV1");
    expect(
      videoExportBlockMessage({
        code: "codec-unsupported",
        codec: "hevc",
        supportedCodecs: [],
      }),
    ).toBe("当前环境无可用视频编码");
  });

  it("阻断/失败/成功/取消分别写入统一 Toast，成功文案包含文件路径", () => {
    const { toasts } = useToast();
    notifyExportBlocked({ code: "empty-content" });
    expect(toasts.value[toasts.value.length - 1]).toMatchObject({
      type: "error",
    });
    expect(toasts.value[toasts.value.length - 1]!.message).toContain(
      "请先在 MIDI 面板加载",
    );

    notifyExportFailed("编码器崩溃");
    expect(toasts.value[toasts.value.length - 1]!.type).toBe("error");
    expect(toasts.value[toasts.value.length - 1]!.message).toContain(
      "导出失败：编码器崩溃",
    );

    notifyExportSucceeded("C:\\exports\\demo.mp4");
    expect(toasts.value[toasts.value.length - 1]!.type).toBe("success");
    expect(toasts.value[toasts.value.length - 1]!.message).toBe(
      "导出完成：C:\\exports\\demo.mp4",
    );

    notifyExportCanceled();
    expect(toasts.value[toasts.value.length - 1]!.type).toBe("info");
    expect(toasts.value[toasts.value.length - 1]!.message).toBe("已取消导出");
  });

  it("Toast 自动消失且可手动关闭", () => {
    vi.useFakeTimers();
    const { toasts } = useToast();
    const first = notifyExportBlocked({ code: "zero-duration" }) as unknown;
    void first;
    expect(toasts.value).toHaveLength(1);
    vi.advanceTimersByTime(3600);
    expect(toasts.value).toHaveLength(0);

    notifyExportCanceled();
    expect(toasts.value).toHaveLength(1);
    const id = toasts.value[0]!.id;
    useToast().dismissToast(id);
    expect(toasts.value).toHaveLength(0);
  });
});
