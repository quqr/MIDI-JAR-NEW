import type { AbcNote } from "./types";

/** 数值夹取到 [min, max]；NaN 归到 min。 */
export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * 全音符数→ 秒。
 *
 * abcjs 的 `setUpAudio()` 返回的 `start` / `duration` 单位是**全音符数**
 * （1/4 音符记为 0.25），既不是秒也不是四分音符数，直接当秒用会导致速度全错。
 * 一小节的时长 = msPerMeasure / 1000，一小节含 `meterNum / meterDen` 个全音符。
 *
 * 拍号为 0 或每小节毫秒数为 0 时无法换算，兜底返回 0。
 */
export function wholeToSeconds(
  whole: number,
  meterNum: number,
  meterDen: number,
  msPerMeasure: number,
): number {
  const wholePerMeasure = meterNum / meterDen;
  if (
    !Number.isFinite(whole) ||
    !Number.isFinite(wholePerMeasure) ||
    !Number.isFinite(msPerMeasure) ||
    wholePerMeasure <= 0 ||
    msPerMeasure <= 0
  ) {
    return 0;
  }
  return (whole / wholePerMeasure) * (msPerMeasure / 1000);
}

/** 时间轴：音符按起始秒排序，另给出总时长与键盘显示范围。 */
export interface AbcTimeline {
  notes: AbcNote[];
  /** 曲末秒数（无音符时为 0） */
  totalSec: number;
  /** 最低/最高 MIDI，供键盘取范围；无音符时为 null */
  minMidi: number | null;
  maxMidi: number | null;
}

/**
 * 规整一批音符：过滤非法值、按 起始秒→音高 排序（和弦音在 abcjs 输出里
 * 不按音高排序，不排序会导致高亮与导出的和弦音顺序随机）、夹取音高与力度、
 * 并算出总时长与音域。
 */
export function buildTimeline(notes: readonly AbcNote[]): AbcTimeline {
  const clean = notes
    .filter(
      (n) =>
        Number.isFinite(n.midi) &&
        Number.isFinite(n.startSec) &&
        Number.isFinite(n.durationSec) &&
        n.startSec >= 0,
    )
    .map((n) => ({
      midi: Math.round(clamp(n.midi, 0, 127)),
      startSec: Math.max(0, n.startSec),
      durationSec: Math.max(0, n.durationSec),
      velocity: clamp(n.velocity, 0, 1),
    }))
    .sort((a, b) => a.startSec - b.startSec || a.midi - b.midi);

  if (clean.length === 0) {
    return { notes: [], totalSec: 0, minMidi: null, maxMidi: null };
  }
  const last = clean[clean.length - 1];
  return {
    notes: clean,
    totalSec: last.startSec + last.durationSec,
    minMidi: Math.min(...clean.map((n) => n.midi)),
    maxMidi: Math.max(...clean.map((n) => n.midi)),
  };
}
