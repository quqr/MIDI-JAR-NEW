import type { MeasureInfo } from "@/domain/satb/model/time";
import { ticksPerBeat } from "@/domain/satb/model/time";
import {
  HEADER_HEIGHT,
  MAX_MIDI,
  MIN_MIDI,
  PIANO_WIDTH,
  ROW_HEIGHT,
  RULER_HEIGHT,
  midiToY,
  tickToX,
} from "../viewport";
import { isBlackKey } from "../geometry";
import type { RollPalette } from "../theme";

/**
 * 视口固定层：标尺（横向跟随 scrollLeft）与钢琴键条（纵向跟随 scrollTop）。
 * 内容画布负责网格/音符/覆盖层，本层覆盖在左上两条边上，滚动时保持可见。
 */

export interface AxisOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  measures: MeasureInfo[];
  palette: RollPalette;
  ppq: number;
  pixelsPerBeat: number;
  scrollLeft: number;
  scrollTop: number;
}

function drawKeys({ ctx, height, palette, scrollTop }: AxisOptions) {
  if (height <= HEADER_HEIGHT) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, HEADER_HEIGHT, PIANO_WIDTH, height - HEADER_HEIGHT);
  ctx.clip();

  ctx.font = "10px ui-monospace, monospace";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let midi = MAX_MIDI; midi >= MIN_MIDI; midi -= 1) {
    const y = midiToY(midi) - scrollTop;
    if (y + ROW_HEIGHT < HEADER_HEIGHT || y > height) continue;
    ctx.fillStyle = palette.rowWhite;
    ctx.fillRect(0, y, PIANO_WIDTH, ROW_HEIGHT);
    if (isBlackKey(midi)) {
      // 黑键画成短键块，键条才读得出「钢琴」而不是条纹表格。
      ctx.fillStyle = palette.keyBlack;
      ctx.beginPath();
      ctx.roundRect(0, y + 1, PIANO_WIDTH * 0.62, ROW_HEIGHT - 2, 2);
      ctx.fill();
    }
    ctx.strokeStyle = palette.gridBeat;
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(0, y + ROW_HEIGHT - 0.5);
    ctx.lineTo(PIANO_WIDTH, y + ROW_HEIGHT - 0.5);
    ctx.stroke();
    if (midi % 12 === 0) {
      ctx.fillStyle = palette.mutedText;
      ctx.globalAlpha = 0.75;
      ctx.textAlign = "right";
      ctx.fillText(`C${midi / 12 - 1}`, PIANO_WIDTH - 5, y + ROW_HEIGHT / 2);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function drawRuler(options: AxisOptions) {
  const { ctx, width, palette, ppq, pixelsPerBeat, measures } = options;
  const { scrollLeft } = options;
  ctx.save();
  ctx.fillStyle = palette.header;
  ctx.fillRect(0, 0, width, HEADER_HEIGHT);

  ctx.beginPath();
  ctx.rect(PIANO_WIDTH, 0, Math.max(0, width - PIANO_WIDTH), HEADER_HEIGHT);
  ctx.clip();

  ctx.font = "11px ui-sans-serif, system-ui";
  ctx.textBaseline = "middle";
  for (const measure of measures) {
    const x = tickToX(measure.startTick, ppq, pixelsPerBeat) - scrollLeft;
    if (x > width) break;
    if (x < PIANO_WIDTH - 1) continue;

    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = palette.gridMeasure;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, RULER_HEIGHT - 10);
    ctx.lineTo(x + 0.5, RULER_HEIGHT);
    ctx.stroke();

    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.text;
    ctx.textAlign = "left";
    ctx.fillText(String(measure.number), x + 4, RULER_HEIGHT / 2);

    const beatLength = ticksPerBeat(ppq, measure.denominator);
    for (
      let tick = measure.startTick;
      tick < measure.endTick;
      tick += beatLength
    ) {
      const beatX = tickToX(tick, ppq, pixelsPerBeat) - scrollLeft;
      if (beatX <= PIANO_WIDTH) continue;
      if (beatX > width) break;
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = palette.gridBeat;
      ctx.beginPath();
      ctx.moveTo(beatX + 0.5, RULER_HEIGHT - 6);
      ctx.lineTo(beatX + 0.5, RULER_HEIGHT);
      ctx.stroke();
    }
  }

  // 标尺下沿与 HEADER 下沿各一条淡线：上方是标尺，中间留给后续的和弦轨。
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = palette.gridMeasure;
  ctx.beginPath();
  ctx.moveTo(PIANO_WIDTH, RULER_HEIGHT - 0.5);
  ctx.lineTo(width, RULER_HEIGHT - 0.5);
  ctx.moveTo(0, HEADER_HEIGHT - 0.5);
  ctx.lineTo(width, HEADER_HEIGHT - 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawCorner(options: AxisOptions) {
  const { ctx, palette } = options;
  ctx.save();
  ctx.fillStyle = palette.header;
  ctx.fillRect(0, 0, PIANO_WIDTH, HEADER_HEIGHT);

  ctx.globalAlpha = 0.6;
  ctx.strokeStyle = palette.gridMeasure;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PIANO_WIDTH - 0.5, 0);
  ctx.lineTo(PIANO_WIDTH - 0.5, HEADER_HEIGHT);
  ctx.moveTo(0, HEADER_HEIGHT - 0.5);
  ctx.lineTo(PIANO_WIDTH, HEADER_HEIGHT - 0.5);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = palette.mutedText;
  ctx.font = "10px ui-sans-serif, system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("SATB", PIANO_WIDTH / 2, HEADER_HEIGHT / 2);
  ctx.restore();
}

export function drawAxis(options: AxisOptions) {
  const { ctx, width, height } = options;
  ctx.clearRect(0, 0, width, height);
  drawRuler(options);
  drawKeys(options);
  drawCorner(options);
}
