import { Container } from "pixi.js";
import type { AuraConfig, ParticleConfig, ScheduledNote } from "../types";
import type { KeyboardRenderer } from "./KeyboardRenderer";
import { NoteBlockPool, type NoteBlock } from "./NoteBlockPool";
import { RealtimeModeController } from "./RealtimeModeController";
import { SynthesiaModeController } from "./SynthesiaModeController";
import {
  NoteBlockRenderer,
  isBlackKey,
  BLACK_KEY_WIDTH_RATIO,
} from "./NoteBlockRenderer";
import { NoteBlockStateSync } from "./NoteBlockStateSync";
import { Event } from "@/utils/delegate";
export type NoteBlockMode = "realtime" | "synthesia";
export class NoteBlockSystem {
  private particleConfig: ParticleConfig | null = null;
  private auraConfig: AuraConfig | null = null;
  private keyboardRenderer: KeyboardRenderer | null = null;
  private width = 0;
  private height = 0;
  private mode: NoteBlockMode = "realtime";
  private active: NoteBlock[] = [];
  private pool = new NoteBlockPool();
  private realtime: RealtimeModeController;
  private synthesia: SynthesiaModeController;
  private renderer: NoteBlockRenderer;
  private stateSync: NoteBlockStateSync;
  readonly onNoteTrigger = new Event<{
    midi: number;
    velocity: number;
    hand?: string;
  }>();
  readonly onNoteEnd = new Event<{ midi: number }>();
  private _blockPosBuffer: Array<{
    midi: number;
    normX: number;
    normY: number;
    blockWidth: number;
    blockHeight: number;
  }> = [];
  constructor() {
    this.realtime = new RealtimeModeController(
      this.pool,
      () => this.active,
      () => this.height,
      () => this.pixelsPerSecond(),
    );
    this.synthesia = new SynthesiaModeController(
      this.pool,
      () => this.active,
      this.realtime,
      () => this.height,
      () => this.particleConfig,
      () => this.mode,
      this.onNoteTrigger,
      this.onNoteEnd,
      (note) => this.noteKey(note),
    );
    this.renderer = new NoteBlockRenderer(
      () => this.particleConfig,
      () => this.auraConfig,
      () => this.keyboardRenderer,
      () => this.width,
      () => this.height,
      () => this.active,
      () => this.realtime.getTriggeredSet(),
    );
    this.stateSync = new NoteBlockStateSync(
      this.pool,
      () => this.active,
      this.synthesia,
      () => this.height,
      () => this.particleConfig,
      () => this.mode,
      () => this.pixelsPerSecond(),
      (note) => this.noteKey(note),
    );
  }
  init(
    container: Container,
    particleConfig: ParticleConfig,
    auraConfig: AuraConfig,
  ): void {
    if (!container) return;
    this.particleConfig = particleConfig;
    this.auraConfig = auraConfig;
    this.renderer.init(container);
  }
  resize(
    width: number,
    height: number,
    _dpr: number,
    keyboardRenderer: KeyboardRenderer,
  ): void {
    this.width = width;
    this.height = height;
    this.keyboardRenderer = keyboardRenderer;
  }
  setMode(mode: NoteBlockMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.clearNoteBlocks();
  }
  getMode(): NoteBlockMode {
    return this.mode;
  }
  clearNoteBlocks(): void {
    const active = this.active;
    for (const b of active) this.pool.release(b);
    active.length = 0;
    this.realtime.reset();
    this.synthesia.resetSequence();
    this.synthesia.clearVisualState();
    this.synthesia.clearTriggeredAndEndedKeys();
  }
  clearVisualBlocks(): void {
    const active = this.active;
    for (const b of active) this.pool.release(b);
    active.length = 0;
    this.realtime.clearVisualState();
    this.synthesia.clearVisualState();
  }
  setParticleConfig(config: ParticleConfig): void {
    this.particleConfig = config;
  }
  setPointerState(x: number, y: number, active: boolean): void {
    this.renderer.setPointer(x, y, active);
  }
  setAuraConfig(config: AuraConfig): void {
    this.auraConfig = config;
  }
  scheduleSynthesiaNotes(notes: ScheduledNote[]): void {
    this.synthesia.scheduleSynthesiaNotes(notes);
  }
  setTransportTime(t: number): void {
    this.synthesia.setTransportTime(t);
  }
  setTransportPlaying(playing: boolean): void {
    this.synthesia.setTransportPlaying(playing);
  }
  clearBlocks(): void {
    const active = this.active;
    for (let i = active.length - 1; i >= 0; i--) {
      this.pool.release(active[i]);
    }
    active.length = 0;
    this.synthesia.clearVisualState();
    this.synthesia.clearTriggeredAndEndedKeys();
    this.synthesia.clearTransportState();
  }
  triggerSynthesiaNote(midi: number, _velocity: number): void {
    this.synthesia.triggerSynthesiaNote(midi, _velocity);
  }
  releaseSynthesiaNote(midi: number): void {
    this.synthesia.releaseSynthesiaNote(midi);
  }
  getActiveMidiNotes(): number[] {
    return this.realtime.getActiveMidiNotes();
  }
  getActiveBlockPositions(
    keyboardRenderer: KeyboardRenderer,
    totalHeight: number,
  ): ReadonlyArray<{
    midi: number;
    normX: number;
    normY: number;
    blockWidth: number;
    blockHeight: number;
  }> {
    const result = this._blockPosBuffer;
    result.length = 0; // 复用数组，清空但保留容量
    const whiteKeyWidth = keyboardRenderer.getWhiteKeyWidth();
    const blackKeyWidth = whiteKeyWidth * BLACK_KEY_WIDTH_RATIO;
    for (const b of this.active) {
      if (!b.triggered || b.ended) continue;
      const isBlack = isBlackKey(b.midi);
      const blockWidth = isBlack ? blackKeyWidth * 0.9 : whiteKeyWidth * 0.85;
      const blockHeight = b.height <= 0 ? blockWidth : b.height;
      const normX = keyboardRenderer.midiToX(b.midi) / this.width;
      const normY = 1 - b.y / totalHeight;
      result.push({
        midi: b.midi,
        normX,
        normY: Math.max(0, Math.min(1, normY)),
        blockWidth,
        blockHeight,
      });
    }
    return result;
  }
  playRealtimeNote(midi: number, velocity: number): void {
    this.realtime.playRealtimeNote(midi, velocity);
  }
  releaseRealtimeNote(midi: number): void {
    this.realtime.releaseRealtimeNote(midi);
  }
  playRealtimeNoteFromMidi(midi: number, velocity: number): void {
    this.realtime.playRealtimeNoteFromMidi(midi, velocity);
  }
  releaseRealtimeNoteFromMidi(midi: number): void {
    this.realtime.releaseRealtimeNoteFromMidi(midi);
  }
  update(deltaTime: number): void {
    if (!this.particleConfig) return;
    const pps = this.pixelsPerSecond();
    const dt = Math.min(deltaTime, 0.1);
    if (this.synthesia.isTransportPlaying()) {
      this.synthesia.update(pps);
    }
    if (this.mode === "realtime") {
      this.realtime.updateBlocks(pps, dt);
    }
  }
  render(): void {
    this.renderer.render();
  }
  setRenderTime(ms: number | null): void {
    this.renderer.renderTimeMs = ms;
  }
  getActiveBlockCount(): number {
    return this.active.length;
  }
  getPoolSize(): number {
    return this.pool.getPoolSize();
  }
  syncToTime(time: number): void {
    this.stateSync.syncToTime(time);
  }
  dispose(): void {
    this.clearNoteBlocks();
    this.pool.clear();
    this.renderer.dispose();
  }
  private pixelsPerSecond(): number {
    if (!this.particleConfig) return 200;
    return this.particleConfig.speed * 100;
  }
  private noteKey(note: {
    trackIndex: number;
    midi: number;
    time: number;
    key?: string;
  }): string {
    return note.key ?? `${note.trackIndex}-${note.midi}-${note.time}`;
  }
}
