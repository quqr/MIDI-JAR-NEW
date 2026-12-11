import type { SatbSession } from "@/domain/satb/model/session";
import {
  MAX_MIDI,
  MIN_MIDI,
  ROW_HEIGHT,
  HEADER_HEIGHT,
  tickToX,
} from "../viewport";
import type { Rect } from "../geometry";
import type { RollPalette } from "../theme";

/** 覆盖层：锁定/可编辑区间、选区框、播放头。 */

export function drawEditableRanges(
  ctx: CanvasRenderingContext2D,
  session: SatbSession,
  palette: RollPalette,
  ppq: number,
  pixelsPerBeat: number,
  height: number,
) {
  ctx.save();
  const rollTop = HEADER_HEIGHT;
  const rollHeight = (MAX_MIDI - MIN_MIDI + 1) * ROW_HEIGHT;
  for (const range of session.editableRanges) {
    const x = tickToX(range.fromTick, ppq, pixelsPerBeat);
    const w = tickToX(range.toTick, ppq, pixelsPerBeat) - x;
    ctx.globalAlpha = range.editable ? 0.06 : 0.14;
    ctx.fillStyle = range.editable ? palette.selection : palette.locked;
    ctx.fillRect(x, rollTop, Math.max(1, w), rollHeight);
    ctx.globalAlpha = 0.7;
    ctx.strokeStyle = range.editable ? palette.selection : palette.locked;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, rollTop);
    ctx.lineTo(x + 0.5, Math.min(height, rollTop + rollHeight));
    ctx.moveTo(x + w - 0.5, rollTop);
    ctx.lineTo(x + w - 0.5, Math.min(height, rollTop + rollHeight));
    ctx.stroke();
  }
  ctx.restore();
}

export function drawSelectionBox(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  palette: RollPalette,
) {
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = palette.selection;
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = palette.selection;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.width, rect.height);
  ctx.restore();
}

export function drawPlayhead(
  ctx: CanvasRenderingContext2D,
  tick: number,
  palette: RollPalette,
  ppq: number,
  pixelsPerBeat: number,
  height: number,
) {
  const x = tickToX(tick, ppq, pixelsPerBeat);
  ctx.save();
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x, 0);
  ctx.lineTo(x, height);
  ctx.stroke();
  ctx.restore();
}
