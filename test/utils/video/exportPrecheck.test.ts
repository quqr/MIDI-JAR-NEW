import { describe, expect, it } from "vitest";
import {
  isCameraInputValid,
  precheckVideoExport,
  type VideoExportPrecheckInput,
} from "@/utils/video/exportPrecheck";

function baseInput(
  overrides: Partial<VideoExportPrecheckInput> = {},
): VideoExportPrecheckInput {
  return {
    isExporting: false,
    hasContent: true,
    durationSec: 12,
    webCodecsSupported: true,
    codec: "avc",
    codecSupport: { avc: true, hevc: false, av1: false },
    camera: { width: 1920, height: 1080, contentHeightPx: 800, centerYPct: 50 },
    ...overrides,
  };
}

describe("precheckVideoExport", () => {
  it("全部满足时通过", () => {
    expect(precheckVideoExport(baseInput())).toEqual({ ok: true });
  });

  it("导出进行中时阻止重复触发", () => {
    expect(precheckVideoExport(baseInput({ isExporting: true }))).toEqual({
      ok: false,
      error: { code: "already-exporting" },
    });
  });

  it("环境不支持 WebCodecs 时给出原因", () => {
    expect(
      precheckVideoExport(baseInput({ webCodecsSupported: false })),
    ).toEqual({ ok: false, error: { code: "webcodecs-unsupported" } });
  });

  it("无内容 / 时长为 0 / 时长为非有限值时给出明确原因", () => {
    expect(precheckVideoExport(baseInput({ hasContent: false }))).toEqual({
      ok: false,
      error: { code: "empty-content" },
    });
    expect(precheckVideoExport(baseInput({ durationSec: 0 }))).toEqual({
      ok: false,
      error: { code: "zero-duration" },
    });
    expect(precheckVideoExport(baseInput({ durationSec: Number.NaN }))).toEqual(
      {
        ok: false,
        error: { code: "zero-duration" },
      },
    );
  });

  it("相机取景框无效时阻止导出", () => {
    expect(
      precheckVideoExport(baseInput({ camera: { width: 0, height: 1080 } })),
    ).toEqual({ ok: false, error: { code: "camera-invalid" } });
    expect(
      precheckVideoExport(
        baseInput({
          camera: {
            width: 1920,
            height: 1080,
            contentHeightPx: 0,
          },
        }),
      ),
    ).toEqual({ ok: false, error: { code: "camera-invalid" } });
    expect(
      precheckVideoExport(
        baseInput({
          camera: {
            width: 1920,
            height: 1080,
            centerYPct: Number.NaN,
          },
        }),
      ),
    ).toEqual({ ok: false, error: { code: "camera-invalid" } });
    expect(
      isCameraInputValid({ width: 1280, height: 720, centerYPct: 50 }),
    ).toBe(true);
  });

  it("当前编码不支持时返回可选编码列表", () => {
    const result = precheckVideoExport(
      baseInput({
        codec: "hevc",
        codecSupport: { avc: true, hevc: false, av1: true },
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: {
        code: "codec-unsupported",
        codec: "hevc",
        supportedCodecs: ["avc", "av1"],
      },
    });
  });

  it("全部编码不可用时可选列表为空", () => {
    const result = precheckVideoExport(
      baseInput({ codecSupport: { avc: false, hevc: false, av1: false } }),
    );
    expect(result).toEqual({
      ok: false,
      error: {
        code: "codec-unsupported",
        codec: "avc",
        supportedCodecs: [],
      },
    });
  });

  it("阻断顺序：重复触发优先于内容与编码检查", () => {
    const result = precheckVideoExport(
      baseInput({
        isExporting: true,
        hasContent: false,
        durationSec: 0,
        codecSupport: {},
      }),
    );
    expect(result).toEqual({
      ok: false,
      error: { code: "already-exporting" },
    });
  });
});
