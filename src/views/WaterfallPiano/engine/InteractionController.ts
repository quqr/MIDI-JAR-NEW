export interface InteractionControllerDeps {
  xToMidi: (x: number, y: number) => number | null;
  onNoteOn: (midi: number, velocity: number) => void;
  onNoteOff: (midi: number) => void;
}
const DEFAULT_VELOCITY = 90;
export class InteractionController {
  private deps: InteractionControllerDeps;
  private canvas: HTMLCanvasElement | null = null;
  private pointerDown = false;
  private activePointerMidi: number | null = null;
  constructor(deps: InteractionControllerDeps) {
    this.deps = deps;
  }
  enable(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", this.onPointerDown);
    canvas.addEventListener("pointermove", this.onPointerMove);
    canvas.addEventListener("pointerup", this.onPointerUp);
    canvas.addEventListener("pointercancel", this.onPointerUp);
    canvas.addEventListener("pointerleave", this.onPointerUp);
  }
  disable(): void {
    if (this.canvas) {
      this.canvas.removeEventListener("pointerdown", this.onPointerDown);
      this.canvas.removeEventListener("pointermove", this.onPointerMove);
      this.canvas.removeEventListener("pointerup", this.onPointerUp);
      this.canvas.removeEventListener("pointercancel", this.onPointerUp);
      this.canvas.removeEventListener("pointerleave", this.onPointerUp);
      this.canvas = null;
    }
    if (this.activePointerMidi !== null) {
      this.deps.onNoteOff(this.activePointerMidi);
      this.activePointerMidi = null;
    }
    this.pointerDown = false;
  }
  dispose(): void {
    this.disable();
  }
  private onPointerDown = (e: PointerEvent): void => {
    this.pointerDown = true;
    const midi = this.deps.xToMidi(e.offsetX, e.offsetY);
    if (midi !== null) {
      this.activePointerMidi = midi;
      this.deps.onNoteOn(midi, DEFAULT_VELOCITY);
    }
  };
  private onPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown) return;
    const midi = this.deps.xToMidi(e.offsetX, e.offsetY);
    if (midi !== null && midi !== this.activePointerMidi) {
      if (this.activePointerMidi !== null) {
        this.deps.onNoteOff(this.activePointerMidi);
      }
      this.activePointerMidi = midi;
      this.deps.onNoteOn(midi, DEFAULT_VELOCITY);
    }
  };
  private onPointerUp = (): void => {
    this.pointerDown = false;
    if (this.activePointerMidi !== null) {
      this.deps.onNoteOff(this.activePointerMidi);
      this.activePointerMidi = null;
    }
  };
}
