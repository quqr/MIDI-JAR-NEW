import type { TuneObject } from "abcjs";
import { createLogger } from "@/utils/logger";
import { stripHtmlTags } from "./abcSource";
import { buildTimeline } from "./abcTiming";
import type { AbcNote, AbcParseResult } from "./types";

const logger = createLogger("AbcNotation");

type AbcjsRuntime = typeof import("./abcjsRuntime");
let abcjsPromise: Promise<AbcjsRuntime> | null = null;

/** 按需加载 abcjs（失败后允许下次重试） */
function loadAbcjs(): Promise<AbcjsRuntime> {
  if (!abcjsPromise) {
    abcjsPromise = import("./abcjsRuntime").catch((e: unknown) => {
      abcjsPromise = null;
      throw e;
    });
  }
  return abcjsPromise;
}

function emptyResult(): AbcParseResult {
  return { notes: [], bpm: 120, meterNum: 4, meterDen: 4, warnings: [] };
}

/** abcjs 的警告消息含富文本标签，统一剥标签后返回 */
function collectWarnings(tune: TuneObject | undefined): string[] {
  return (tune?.warnings ?? []).map(stripHtmlTags).filter((w) => w.length > 0);
}

/**
 * 渲染 ABC 到 DOM 容器（异步加载 abcjs）。
 *
 * 坑：`renderAbc` 的 Selector 参数传字符串时是**element ID 而非 CSS 选择器**，
 * 传 `"#abc"` 会静默返回 0 个 tune 且无任何报错。故本函数强制收 HTMLElement。
 *
 * 注意：语法错误不抛异常，仍会渲染出 tune，错误信息在 `tune.warnings` 里。
 */
export async function renderAbcTune(
  el: HTMLElement,
  source: string,
  foregroundColor: string,
): Promise<TuneObject | null> {
  if (!source.trim()) {
    el.replaceChildren();
    return null;
  }
  try {
    const { default: abcjs } = await loadAbcjs();
    const tunes = abcjs.renderAbc(el, source, {
      responsive: "resize",
      paddingleft: 8,
      paddingright: 8,
      paddingtop: 8,
      paddingbottom: 8,
      // abcjs 不会自动跟随 daisyUI 主题，须由调用方把实际色值传进来
      foregroundColor,
      // 同步产出便于定位的 DOM class（默认是乱码式命名）
      add_classes: true,
    }) as TuneObject[];
    return tunes?.[0] ?? null;
  } catch (e) {
    logger.error("[AbcNotation] renderAbc failed: " + String(e));
    return null;
  }
}

/**
 * 从 ABC 源码抽音符（播放 / 高亮 / 导出三处共用的唯一数据源）。
 *
 * 坑：abcjs `setUpAudio()` 返回的 `start` / `duration` 单位是**全音符数**
 * （1/4 音符记为 0.25），既不是秒也不是四分音符数，直接当秒用速度会全错。
 * `volume` 是 0-127，需归一化到 0-1 才能喂 `@tonejs/midi` 与 `PianoKeyboard`。
 *
 * abcjs 的 `parseOnly` / `getMidiFile` 只处理第一首 tune，多曲文件的其余部分在此被忽略。
 */
export async function extractNotes(source: string): Promise<AbcParseResult> {
  if (!source.trim()) return emptyResult();
  try {
    const { default: abcjs } = await loadAbcjs();
    const tune = (abcjs.parseOnly(source, {}) as TuneObject[])?.[0];
    if (!tune) return emptyResult();

    const warnings = collectWarnings(tune);
    const audio = tune.setUpAudio({});
    const meter = tune.getMeterFraction();
    const meterNum = meter?.num ?? 4;
    const meterDen = meter?.den ?? 4;
    const msPerMeasure = tune.millisecondsPerMeasure();
    const secPerWhole = msPerMeasure / 1000 / (meterNum / meterDen) || 0;

    const raw: AbcNote[] = [];
    // tracks 与 ABC 的 V: 声部对应；单声部 ABC 也可能返回多条，遍历时不可假定声部数
    for (const track of audio.tracks ?? []) {
      for (const ev of track) {
        if (ev.cmd !== "note") continue;
        raw.push({
          midi: ev.pitch,
          startSec: ev.start * secPerWhole,
          durationSec: ev.duration * secPerWhole,
          velocity: Math.min(1, Math.max(0, ev.volume / 127)),
        });
      }
    }

    return {
      // 和弦音在 abcjs 输出里不按音高排序，统一交给 buildTimeline 排序
      notes: buildTimeline(raw).notes,
      bpm: tune.getBpm() || 120,
      meterNum,
      meterDen,
      warnings,
    };
  } catch (e) {
    logger.error("[AbcNotation] extractNotes failed: " + String(e));
    return emptyResult();
  }
}

/**
 * ABC 源码 → 标准 MIDI 文件字节。
 *
 * 刻意**不用** abcjs 自带的 `synth.getMidiFile(src, { midiOutputType: "binary" })`：
 * 其 binary 分支硬编码「每字节 3 字符」假设，而写音高时pitch < 16 只输出 1 位十六进制，
 * 导致字节错位。实测 `C,,,,E`（C0 = MIDI 12）经该路径导出后只剩 1 个音高错误的音符。
 *
 * 改走 `@tonejs/midi` 写入（项目既有依赖，写 API 完整），顺带让导出可被jsdom 单测覆盖。
 * `@tonejs/midi` 仅在导出时加载，同样不占页面首屏。
 */
export async function exportMidiBytes(
  result: AbcParseResult,
  title: string,
): Promise<Uint8Array | null> {
  if (result.notes.length === 0) return null;
  try {
    const { Midi } = await import("@tonejs/midi");
    const midi = new Midi();
    midi.header.name = title;
    midi.header.setTempo(result.bpm);
    const track = midi.addTrack();
    track.name = title;
    track.channel = 0;
    for (const n of result.notes) {
      track.addNote({
        midi: n.midi,
        velocity: n.velocity,
        time: n.startSec,
        duration: n.durationSec,
      });
    }
    return midi.toArray();
  } catch (e) {
    logger.error("[AbcNotation] exportMidiBytes failed: " + String(e));
    return null;
  }
}

/** Uint8Array →独立 ArrayBuffer（Tauri 的 writeTempFile 走裸二进制通道） */
export function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
}
