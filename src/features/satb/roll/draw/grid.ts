import type { MeasureInfo } from "@/domain/satb/model/time";
import { ticksPerBeat } from "@/domain/satb/model/time";
import {
  HEADER_HEIGHT,
  PIANO_WIDTH,
  ROW_HEIGHT,
  MAX_MIDI,
  MIN_MIDI,
  tickToX,
} from "../viewport";
import { isBlackKey } from "../geometry";
import type { RollPalette } from "../theme";

/** 卷帘网格、钢琴键条与标尺绘制。 */

export interface GridOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  measures: MeasureInfo[];
  palette: RollPalette;
  ppq: number;
  pixelsPerBeat: number;
}

function drawKeyStrip(ctx: CanvasRenderingContext2D, palette: RollPalette) {
  ctx.save();
  for (let midi = MAX_MIDI; midi >= MIN_MIDI; midi -= 1) {
    const y = HEADER_HEIGHT + (MAX_MIDI - midi) * ROW_HEIGHT;
    ctx.fillStyle = isBlackKey(midi) ? palette.rowBlack : palette.rowWhite;
    ctx.fillRect(0, y, PIANO_WIDTH, ROW_HEIGHT);
    ctx.strokeStyle = palette.gridBeat;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y + ROW_HEIGHT + 0.5);
    ctx.lineTo(PIANO_WIDTH, y + ROW_HEIGHT + 0.5);
    ctx.stroke();
    if (midi % 12 === 0) {
      ctx.fillStyle = palette.mutedText;
      ctx.font = "10px ui-monospace, monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`C${midi / 12 - 1}`, PIANO_WIDTH - 6, y + ROW_HEIGHT / 2);
    }
  }
  ctx.strokeStyle = palette.gridMeasure;
  ctx.globalAlpha = 0.4;
  ctx.beginPath();
  ctx.moveTo(PIANO_WIDTH + 0.5, HEADER_HEIGHT);
  ctx.lineTo(
    PIANO_WIDTH + 0.5,
    HEADER_HEIGHT + (MAX_MIDI - MIN_MIDI + 1) * ROW_HEIGHT,
  );
  ctx.stroke();
  ctx.restore();
}

function drawRowBackground(
  ctx: CanvasRenderingContext2D,
  palette: RollPalette,
) {
  ctx.save();
  ctx.fillStyle = palette.rowWhite;
  ctx.fillRect(
    PIANO_WIDTH,
    HEADER_HEIGHT,
    100000,
    (MAX_MIDI - MIN_MIDI + 1) * ROW_HEIGHT,
  );
  for (let midi = MAX_MIDI; midi >= MIN_MIDI; midi -= 1) {
    if (!isBlackKey(midi)) continue;
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = palette.rowBlack;
    ctx.fillRect(
      PIANO_WIDTH,
      HEADER_HEIGHT + (MAX_MIDI - midi) * ROW_HEIGHT,
      100000,
      ROW_HEIGHT,
    );
  }
  ctx.restore();
}

export function drawGrid({
  ctx,
  width,
  height,
  measures,
  palette,
  ppq,
  pixelsPerBeat,
}: GridOptions) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, width, height);
  drawRowBackground(ctx, palette);

  ctx.save();
  ctx.fillStyle = palette.header;
  ctx.fillRect(0, 0, width, HEADER_HEIGHT);
  drawKeyStrip(ctx, palette);

  ctx.font = "11px ui-sans-serif, system-ui";
  ctx.textBaseline = "middle";
  for (const measure of measures) {
    const x = tickToX(measure.startTick, ppq, pixelsPerBeat);
    ctx.strokeStyle = palette.gridMeasure;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, HEADER_HEIGHT);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.text;
    ctx.textAlign = "left";
    ctx.fillText(String(measure.number), x + 4, 16);

    const beatLength = ticksPerBeat(ppq, measure.denominator);
    for (
      let tick = measure.startTick;
      tick < measure.endTick;
      tick += beatLength
    ) {
      if (tick === measure.startTick) continue;
      const beatX = tickToX(tick, ppq, pixelsPerBeat);
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = palette.gridBeat;
      ctx.beginPath();
      ctx.moveTo(beatX + 0.5, HEADER_HEIGHT);
      ctx.lineTo(beatX + 0.5, height);
      ctx.stroke();
    }
  }
  ctx.restore();
}
