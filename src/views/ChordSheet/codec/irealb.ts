/**
 * irealb:// / irealbook:// 分享链接的双向编解码。
 *
 * 链接结构：
 * - irealb://（新格式）：payload 经 URL 编码；单曲 10 个 `=` 分隔字段
 *   （标题=作曲者=空=风格=调号=移调=和弦串=伴奏风格=BPM=重复遍数），
 *   多曲以 `===` 连接，末段可为播放列表名（缺字段的段会被跳过）
 * - irealbook://（老格式）：6 字段（标题=作曲者=风格=调号=保留=和弦串），
 *   多曲直接以 `=` 连接成 6 的倍数段
 * - 和弦串可带 "1r34LbKcu7" 前缀的混淆形态
 */
import type { ChordSheetSong } from "../domain/types";
import { parseProgression, serializeProgression } from "./progression";

const OBFUSCATION_TAG = "1r34LbKcu7";

/** 明文片段与其混淆形态的替换表。 */
const SUBSTITUTIONS = [
  { plain: "   ", coded: "XyQ" },
  { plain: "| x", coded: "Kcl" },
  { plain: " |", coded: "LZ" },
] as const;

/** 将 chars[start..start+span] 区间做对称交换翻转（中间 0-2 个字符保持原位）。 */
function reverseSpan(chars: string[], start: number, span: number): void {
  const swaps = Math.floor(span / 2);
  for (let k = 0; k < swaps; k++) {
    const head = start + k;
    const tail = start + span - k;
    const temp = chars[head];
    chars[head] = chars[tail];
    chars[tail] = temp;
  }
}

function obfuscate(plain: string): string {
  if (plain.length < 5) return plain;
  const source = plain.split("");
  const out = (OBFUSCATION_TAG + plain).split("");
  const length = plain.length;

  let i = 0;
  while (i < length - 4) {
    const hit = SUBSTITUTIONS.find((sub) => {
      for (let k = 0; k < sub.plain.length; k++) {
        if (source[i + k] !== sub.plain[k]) return false;
      }
      return true;
    });
    if (hit) {
      for (let k = 0; k < hit.coded.length; k++)
        out[i + OBFUSCATION_TAG.length + k] = hit.coded[k];
      i += hit.plain.length;
    } else {
      i++;
    }
  }

  i = 0;
  while (i + 51 < length) {
    reverseSpan(out, i + OBFUSCATION_TAG.length, 49);
    reverseSpan(out, i + OBFUSCATION_TAG.length + 5, 39);
    reverseSpan(out, i + OBFUSCATION_TAG.length + 10, 29);
    i += 50;
  }
  return out.join("");
}

function deobfuscate(text: string): string {
  if (text.length < 11 || !text.startsWith(OBFUSCATION_TAG)) return text;
  const chars = text.slice(OBFUSCATION_TAG.length).split("");
  const length = chars.length;

  let i = 0;
  while (i + 51 < length) {
    reverseSpan(chars, i + 10, 29);
    reverseSpan(chars, i + 5, 39);
    reverseSpan(chars, i, 49);
    i += 50;
  }

  i = 0;
  while (i < length - 4) {
    const hit = SUBSTITUTIONS.find((sub) => {
      for (let k = 0; k < sub.coded.length; k++) {
        if (chars[i + k] !== sub.coded[k]) return false;
      }
      return true;
    });
    if (hit) {
      for (let k = 0; k < hit.plain.length; k++) chars[i + k] = hit.plain[k];
      i += hit.plain.length;
    } else {
      i++;
    }
  }
  return chars.join("");
}

function newSongId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `chord-sheet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function toInt(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function buildSong(
  title: string,
  composer: string,
  style: string,
  key: string,
  transpose: string | undefined,
  progression: string,
  bpm: number,
  repeats: number,
): ChordSheetSong | null {
  if (!title || !composer || !style || !key || !progression) return null;
  return {
    id: newSongId(),
    title,
    composer,
    style,
    key,
    transpose: transpose || undefined,
    bpm,
    repeats,
    progression: parseProgression(deobfuscate(progression)),
  };
}

function parseModernSongSegment(segment: string): ChordSheetSong | null {
  const f = segment.split("=");
  return buildSong(
    f[0] ?? "",
    f[1] ?? "",
    f[3] ?? "",
    f[4] ?? "",
    f[5],
    f[6] ?? "",
    toInt(f[8], 120),
    toInt(f[9], 1),
  );
}

function parseLegacySongFields(fields: string[]): ChordSheetSong | null {
  return buildSong(
    fields[0] ?? "",
    fields[1] ?? "",
    fields[2] ?? "",
    fields[3] ?? "",
    undefined,
    fields[5] ?? "",
    120,
    1,
  );
}

export function decodeIrealb(input: string): ChordSheetSong[] {
  let payload: string;
  let legacy = false;
  if (input.startsWith("irealb://")) {
    payload = input.slice("irealb://".length);
  } else if (input.startsWith("irealbook://")) {
    payload = input.slice("irealbook://".length);
    legacy = true;
  } else {
    throw new Error("unsupported scheme: expected irealb:// or irealbook://");
  }

  try {
    payload = decodeURIComponent(payload);
  } catch {
    // URL 解码失败时按原文处理
  }

  const songs: ChordSheetSong[] = [];
  if (legacy) {
    const fields = payload.split("=");
    for (let start = 0; start + 5 < fields.length; start += 6) {
      const song = parseLegacySongFields(fields.slice(start, start + 6));
      if (song) songs.push(song);
    }
  } else {
    for (const segment of payload.split("===")) {
      if (!segment.trim()) continue;
      const song = parseModernSongSegment(segment);
      if (song) songs.push(song);
    }
  }

  if (songs.length === 0) {
    throw new Error(
      `no valid songs found in ${legacy ? "irealbook" : "irealb"} URL`,
    );
  }
  return songs;
}

export interface EncodeIrealbOptions {
  /** 是否对和弦串做论坛混淆。 */
  obfuscated?: boolean;
}

export function encodeIrealb(
  songs: ChordSheetSong[],
  options: EncodeIrealbOptions = {},
): string {
  const segments = songs.map((song) => {
    const progression = serializeProgression(song.progression);
    const stored = options.obfuscated ? obfuscate(progression) : progression;
    return [
      song.title,
      song.composer,
      "",
      song.style,
      song.key,
      song.transpose ?? "",
      stored,
      "",
      String(song.bpm),
      String(song.repeats),
    ].join("=");
  });
  return `irealb://${encodeURIComponent(segments.join("==="))}`;
}
