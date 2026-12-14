/**
 * 固定四声部标识。
 * 注意术语：`Voice` 仅指 S/A/T/B；ABC 的 `V:` 字段在目标项目中称为 `AbcVoice`。
 */

export const VOICE_ORDER = ["soprano", "alto", "tenor", "bass"] as const;

export type VoiceId = (typeof VOICE_ORDER)[number];

export const VOICE_SHORT_NAMES: Readonly<
  Record<VoiceId, "S" | "A" | "T" | "B">
> = Object.freeze({
  soprano: "S",
  alto: "A",
  tenor: "T",
  bass: "B",
});

/**
 * 声部的默认中文名，对应源项目 `VOICE_CONFIG[voiceId].name`。
 * 会话轨道名默认存的是声部标识（`soprano`），规则消息与证据标签用这里的名称。
 */
export const VOICE_DEFAULT_NAMES: Readonly<Record<VoiceId, string>> =
  Object.freeze({
    soprano: "女高音",
    alto: "女低音",
    tenor: "男高音",
    bass: "男低音",
  });

/** 默认音域（MIDI 音高，含端点）。可在会话的声部设置里覆盖。 */
export const DEFAULT_VOICE_RANGES: Readonly<
  Record<VoiceId, { minMidi: number; maxMidi: number }>
> = Object.freeze({
  soprano: { minMidi: 60, maxMidi: 81 },
  alto: { minMidi: 53, maxMidi: 74 },
  tenor: { minMidi: 45, maxMidi: 69 },
  bass: { minMidi: 36, maxMidi: 62 },
});

export function isVoiceId(value: unknown): value is VoiceId {
  return (
    typeof value === "string" &&
    (VOICE_ORDER as readonly string[]).includes(value)
  );
}

/** 轨道标识：四声部轨使用 `VoiceId`，额外声部轨使用生成字符串。 */
export type TrackId = VoiceId | string;

export function isVoiceTrackId(value: string): value is VoiceId {
  return isVoiceId(value);
}

/** 生成带前缀的稳定唯一标识。 */
export function createId(prefix: string): string {
  const globalCrypto = globalThis.crypto;
  if (globalCrypto && typeof globalCrypto.randomUUID === "function") {
    return `${prefix}-${globalCrypto.randomUUID()}`;
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}
