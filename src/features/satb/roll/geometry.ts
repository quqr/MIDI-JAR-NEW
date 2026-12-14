import { ROW_HEIGHT, HEADER_HEIGHT } from "./viewport";

/** 卷帘几何：键位判定、音名、渲染层级与命中矩形。 */

export function isBlackKey(midiNote: number) {
  return [1, 3, 6, 8, 10].includes(((midiNote % 12) + 12) % 12);
}

const NOTE_NAMES = [
  "C",
  "C♯",
  "D",
  "E♭",
  "E",
  "F",
  "F♯",
  "G",
  "A♭",
  "A",
  "B♭",
  "B",
];

export function noteName(midiNote: number) {
  return `${NOTE_NAMES[midiNote % 12]}${Math.floor(midiNote / 12) - 1}`;
}

export function orderTracksForRendering<T extends { id: string }>(
  tracks: readonly T[],
  activeTrackId: string,
): T[] {
  const nonActive = tracks.filter((track) => track.id !== activeTrackId);
  const active = tracks.filter((track) => track.id === activeTrackId);
  return [...nonActive, ...active];
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function rectContains(rect: Rect, x: number, y: number) {
  return (
    x >= rect.x &&
    x <= rect.x + rect.width &&
    y >= rect.y &&
    y <= rect.y + rect.height
  );
}

export interface BoxSelection {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export function selectionRect(selection: BoxSelection): Rect {
  return {
    x: Math.min(selection.startX, selection.endX),
    y: Math.min(selection.startY, selection.endY),
    width: Math.abs(selection.endX - selection.startX),
    height: Math.abs(selection.endY - selection.startY),
  };
}

export function rectsIntersect(a: Rect, b: Rect) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

/** 命中测试的容差：小音符也需要可点击区域。 */
export const HIT_PADDING_X = 2;
export const MIN_NOTE_HIT_WIDTH = 6;

export function noteHitRect(rect: Rect): Rect {
  return {
    x: rect.x - HIT_PADDING_X,
    y: rect.y,
    width: Math.max(rect.width + HIT_PADDING_X * 2, MIN_NOTE_HIT_WIDTH),
    height: rect.height,
  };
}

export function rowIndexAtY(y: number) {
  return Math.floor((y - HEADER_HEIGHT) / ROW_HEIGHT);
}
