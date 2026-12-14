import type { VoiceId } from "@/domain/satb/model/ids";
import type { RollPalette } from "../theme";
import type { NoteLayout } from "../layout";

/** 音符绘制：按声部取主题色，锁定音符加重叠斜线。 */

export interface NotesOptions {
  ctx: CanvasRenderingContext2D;
  layouts: NoteLayout[];
  palette: RollPalette;
  selectedIds: ReadonlySet<string>;
  activeTrackId: string;
  lockedIds: ReadonlySet<string>;
}

function voiceColor(palette: RollPalette, voice: VoiceId) {
  return palette.voices[voice];
}

export function drawNotes({
  ctx,
  layouts,
  palette,
  selectedIds,
  activeTrackId,
  lockedIds,
}: NotesOptions) {
  ctx.save();
  for (const layout of layouts) {
    const { rect, track, note } = layout;
    if (track.kind !== "voice") continue;
    const color = voiceColor(palette, track.voice);
    ctx.globalAlpha = track.id === activeTrackId ? 0.95 : 0.62;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, Math.max(3, rect.width), rect.height, 3);
    ctx.fill();

    if (lockedIds.has(note.id)) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, Math.max(3, rect.width), rect.height, 3);
      ctx.clip();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = palette.locked;
      ctx.lineWidth = 1;
      for (let offset = -rect.height; offset < rect.width; offset += 6) {
        ctx.beginPath();
        ctx.moveTo(rect.x + offset, rect.y + rect.height);
        ctx.lineTo(rect.x + offset + rect.height, rect.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    if (selectedIds.has(note.id)) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(
        rect.x - 1,
        rect.y - 1,
        Math.max(4, rect.width) + 2,
        rect.height + 2,
        3,
      );
      ctx.stroke();
    }

    if (rect.width > 26) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = palette.background;
      ctx.font = "10px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(
        note.pitch.step + note.pitch.octave,
        rect.x + 4,
        rect.y + rect.height / 2,
      );
    }
  }
  ctx.restore();
}
