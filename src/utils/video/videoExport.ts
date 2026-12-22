export const VIDEO_CODECS = [
  {
    value: "avc",
    encoderCandidates: ["avc1.640028", "avc1.4d0028", "avc1.42e01e"],
    packetCodec: "avc",
    mime: "video/mp4",
  },
  {
    value: "hevc",
    encoderCandidates: ["hvc1.1.6.L93.B0", "hev1.1.6.L93.B0"],
    packetCodec: "hevc",
    mime: "video/mp4",
  },
  {
    value: "av1",
    encoderCandidates: ["av01.0.08M.08"],
    packetCodec: "av1",
    mime: "video/mp4",
  },
] as const;
export type VideoCodecValue = (typeof VIDEO_CODECS)[number]["value"];
export const VIDEO_CODEC_LABELS: Record<VideoCodecValue, string> = {
  avc: "H.264",
  hevc: "H.265",
  av1: "AV1",
};
export type MuxerVideoCodec = "avc" | "hevc" | "av1";
export interface VideoCodecSpec {
  encoderCodec: string;
  packetCodec: MuxerVideoCodec;
  mime: string;
  hardwareAcceleration?:
    | "no-preference"
    | "prefer-hardware"
    | "prefer-software";
}
export function isWebCodecsSupported(): boolean {
  return (
    typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined"
  );
}
async function probeEncoderConfig(
  encoderCodec: string,
  hw: "prefer-hardware" | "prefer-software" | undefined,
  width: number,
  height: number,
  bitrate: number,
  framerate: number,
): Promise<boolean> {
  try {
    const support = await VideoEncoder.isConfigSupported({
      codec: encoderCodec,
      width,
      height,
      bitrate,
      framerate,
      ...(hw ? { hardwareAcceleration: hw } : {}),
    });
    return support.supported === true;
  } catch {
    return false;
  }
}
/** 硬件加速候选顺序：GPU 优先，其次系统默认，最后强制软件编码兜底 */
const HW_LADDER = ["prefer-hardware", undefined, "prefer-software"] as const;
export async function isCodecSupported(
  codec: VideoCodecValue,
): Promise<boolean> {
  const spec = VIDEO_CODECS.find((c) => c.value === codec);
  if (!spec || !isWebCodecsSupported()) return false;
  for (const encoderCodec of spec.encoderCandidates) {
    for (const hw of HW_LADDER) {
      if (
        await probeEncoderConfig(encoderCodec, hw, 1920, 1080, 8_000_000, 30)
      ) {
        return true;
      }
    }
  }
  return false;
}
/**
 * 返回按优先级排列的全部可行编码配置：GPU → 默认 → 软件兜底。
 * isConfigSupported 探测通过不代表实际编码可用，调用方需按序重试。
 */
export async function selectEncoderSpecs(
  codec: VideoCodecValue,
  width: number,
  height: number,
  bitrate: number,
  framerate: number,
): Promise<VideoCodecSpec[]> {
  const spec = VIDEO_CODECS.find((c) => c.value === codec);
  if (!spec) throw new Error(`未知编码：${codec}`);
  const specs: VideoCodecSpec[] = [];
  for (const hw of HW_LADDER) {
    for (const encoderCodec of spec.encoderCandidates) {
      if (
        await probeEncoderConfig(
          encoderCodec,
          hw,
          width,
          height,
          bitrate,
          framerate,
        )
      ) {
        specs.push({
          encoderCodec,
          packetCodec: spec.packetCodec,
          mime: spec.mime,
          hardwareAcceleration: hw,
        });
      }
    }
  }
  if (specs.length === 0) {
    throw new Error(`当前环境不支持编码 ${codec}（无可用 codec）`);
  }
  return specs;
}
export const VIDEO_RESOLUTIONS = [720, 1080, 1440, 2160] as const;
export const VIDEO_FPS = [30, 60] as const;
export function videoCanvasSizeForRatio(
  ratio: number,
  shortSide: number,
): { width: number; height: number } {
  const even = (n: number): number => Math.max(2, Math.round(n / 2) * 2);
  const maxRatio = 4096 / Math.max(2, shortSide);
  const minRatio = Math.max(2, shortSide) / 4096;
  const r = Math.max(minRatio, Math.min(maxRatio, ratio));
  return r >= 1
    ? { width: even(shortSide * r), height: even(shortSide) }
    : { width: even(shortSide), height: even(shortSide / r) };
}
export function videoBitrate(
  width: number,
  height: number,
  fps: number,
): number {
  const estimate = width * height * fps * 0.15;
  return Math.round(Math.min(40e6, Math.max(4e6, estimate)));
}
