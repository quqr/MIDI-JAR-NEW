import { Particle, ParticleContainer, Texture } from "pixi.js";
import type { BlockParticleConfig } from "../types";
import type { NoteBlock } from "./NoteBlockPool";
export interface BlockRectInfo {
  block: NoteBlock;
  x: number;
  y: number;
  w: number;
  h: number;
  tint: number;
  triggered: boolean;
}
export interface PointerState {
  x: number;
  y: number;
  active: boolean;
}
interface FieldParticle {
  sprite: Particle;
  x: number;
  y: number;
  startX: number;
  startY: number;
  ox: number;
  oy: number;
  targetAlpha: number;
  size: number;
  seed: number;
  depth: number;
  delay: number;
  vx: number;
  vy: number;
  dying: boolean;
}
interface Span {
  particles: FieldParticle[];
  gatherStart: number;
  skipGather: boolean;
  triggered: boolean;
  w: number;
  h: number;
  gridSize: number;
  curRect: BlockRectInfo | null;
}
const MAX_PARTICLES = 30000;
const FOLLOW = 0.22;
const POINTER_SMOOTH = 0.18;
const WHITE_TEX_SIZE = 1;
function hexToInt(hex: string): number {
  const h = hex.replace("#", "").padEnd(6, "0");
  return parseInt(h.slice(0, 6), 16) || 0;
}
const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);
const clamp = (v: number, min: number, max: number): number =>
  Math.min(Math.max(v, min), max);
function mixRgb(c1: number, c2: number, t: number): number {
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r2 = (c2 >> 16) & 0xff;
  const g2 = (c2 >> 8) & 0xff;
  const b2 = c2 & 0xff;
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return (r << 16) | (g << 8) | b;
}
export class NoteBlockParticleField {
  private container: ParticleContainer;
  private slots: FieldParticle[] = [];
  private free: FieldParticle[] = [];
  private spans = new Map<NoteBlock, Span>();
  private presentSet = new Set<NoteBlock>();
  private dying: FieldParticle[] = [];
  private smoothX = 0;
  private smoothY = 0;
  private pointerInit = false;
  constructor() {
    this.container = new ParticleContainer({
      dynamicProperties: {
        position: true,
        vertex: true,
        color: true,
        rotation: false,
        uvs: false,
      },
    });
  }
  get view(): ParticleContainer {
    return this.container;
  }
  setGlow(enabled: boolean): void {
    this.container.blendMode = enabled ? "add" : "normal";
  }
  update(
    rects: BlockRectInfo[],
    cfg: BlockParticleConfig,
    pointer: PointerState,
    now: number,
    width: number,
  ): void {
    if (pointer.active) {
      if (!this.pointerInit) {
        this.smoothX = pointer.x;
        this.smoothY = pointer.y;
        this.pointerInit = true;
      }
      this.smoothX += (pointer.x - this.smoothX) * POINTER_SMOOTH;
      this.smoothY += (pointer.y - this.smoothY) * POINTER_SMOOTH;
    }
    const present = this.presentSet;
    present.clear();
    for (const r of rects) present.add(r.block);
    for (const [block, span] of this.spans) {
      if (!present.has(block)) {
        this.releaseSpanToDying(span, cfg);
        this.spans.delete(block);
      }
    }
    for (const r of rects) {
      let span = this.spans.get(r.block);
      if (!span) {
        span = this.createSpan(r, cfg, now);
        this.spans.set(r.block, span);
      } else {
        const step = Math.max(2, Math.floor(cfg.gridSize));
        const colsChanged =
          Math.floor(r.w / step) !== Math.floor(span.w / step);
        const rowsChanged =
          Math.floor(r.h / step) !== Math.floor(span.h / step);
        if (colsChanged || rowsChanged || span.gridSize !== cfg.gridSize) {
          this.rebuildSpan(span, r, cfg);
        } else if (span.w !== r.w || span.h !== r.h) {
          this.remapSpan(span, r);
        }
      }
      if (r.triggered && !span.triggered) {
        this.burstSpan(span, r, cfg, now);
      }
      span.triggered = r.triggered;
      span.curRect = r;
    }
    const driftT = now * 0.001;
    const useRepel =
      pointer.active && cfg.pointerRepelRadius > 0 && cfg.pointerRepelForce > 0;
    const gatherDur = Math.max(1, cfg.gatherDuration);
    const w = width > 0 ? width : 1;
    const highlight = hexToInt(cfg.highlightColor);
    for (const span of this.spans.values()) {
      const r = span.curRect;
      if (!r) continue;
      const baseTint = r.tint;
      const elapsed = now - span.gatherStart;
      let allDone = true;
      for (const p of span.particles) {
        const progress = span.skipGather
          ? 1
          : clamp((elapsed - p.delay) / gatherDur, 0, 1);
        if (progress < 1) allDone = false;
        const eased = easeOutCubic(progress);
        const targetX = r.x + p.ox;
        const targetY = r.y + p.oy;
        let baseX = p.startX + (targetX - p.startX) * eased;
        let baseY = p.startY + (targetY - p.startY) * eased;
        if (progress >= 1) {
          if (cfg.idleDrift > 0) {
            baseX +=
              Math.sin(driftT * 0.9 + p.seed * 10) * cfg.idleDrift * p.depth;
            baseY +=
              Math.cos(driftT * 0.75 + p.depth * 10) * cfg.idleDrift * p.depth;
          }
          if (useRepel) {
            const dx = baseX - this.smoothX;
            const dy = baseY - this.smoothY;
            const dist = Math.hypot(dx, dy);
            if (dist > 0 && dist < cfg.pointerRepelRadius) {
              const force =
                Math.pow(1 - dist / cfg.pointerRepelRadius, 2) *
                cfg.pointerRepelForce;
              baseX += (dx / dist) * force;
              baseY += (dy / dist) * force;
            }
          }
        }
        p.x += (baseX - p.x) * FOLLOW;
        p.y += (baseY - p.y) * FOLLOW;
        const blend = clamp(targetX / w + (p.seed - 0.5) * 0.35, 0, 1);
        p.sprite.tint = mixRgb(baseTint, highlight, blend);
        p.sprite.alpha = clamp(0.35 + progress * 0.65, 0, 1);
        p.sprite.x = p.x;
        p.sprite.y = p.y;
      }
      if (!span.skipGather && allDone) span.skipGather = true;
    }
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const p = this.dying[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.94;
      p.vy *= 0.94;
      p.sprite.x = p.x;
      p.sprite.y = p.y;
      p.sprite.alpha *= 0.9;
      if (p.sprite.alpha < 0.02) {
        p.sprite.alpha = 0;
        this.dying.splice(i, 1);
        this.free.push(p);
      }
    }
  }
  clear(cfg: BlockParticleConfig, instant: boolean): void {
    for (const span of this.spans.values()) {
      if (instant) {
        for (const p of span.particles) {
          p.sprite.alpha = 0;
          this.free.push(p);
        }
      } else {
        this.releaseSpanToDying(span, cfg);
      }
    }
    this.spans.clear();
  }
  dispose(): void {
    this.spans.clear();
    this.dying.length = 0;
    this.slots.length = 0;
    this.free.length = 0;
    this.container.destroy();
  }
  private acquireSlot(): FieldParticle | null {
    const pooled = this.free.pop();
    if (pooled) {
      pooled.dying = false;
      return pooled;
    }
    if (this.slots.length >= MAX_PARTICLES) return null;
    const sprite = new Particle({
      texture: Texture.WHITE,
      x: 0,
      y: 0,
      scaleX: 1,
      scaleY: 1,
      tint: 0xffffff,
      alpha: 0,
    });
    this.container.addParticle(sprite);
    const p: FieldParticle = {
      sprite,
      x: 0,
      y: 0,
      startX: 0,
      startY: 0,
      ox: 0,
      oy: 0,
      targetAlpha: 1,
      size: 2,
      seed: 0,
      depth: 1,
      delay: 0,
      vx: 0,
      vy: 0,
      dying: false,
    };
    this.slots.push(p);
    return p;
  }
  private createSpan(
    r: BlockRectInfo,
    cfg: BlockParticleConfig,
    now: number,
  ): Span {
    const span: Span = {
      particles: [],
      gatherStart: now,
      skipGather: false,
      triggered: r.triggered,
      w: r.w,
      h: r.h,
      gridSize: cfg.gridSize,
      curRect: r,
    };
    this.populateSpan(span, r, cfg, false);
    return span;
  }
  private populateSpan(
    span: Span,
    r: BlockRectInfo,
    cfg: BlockParticleConfig,
    keepPositions: boolean,
  ): void {
    span.particles = [];
    const step = Math.max(2, Math.floor(cfg.gridSize));
    const cols = Math.max(1, Math.floor(r.w / step));
    const rows = Math.max(1, Math.floor(r.h / step));
    const total = cols * rows;
    const capacity = MAX_PARTICLES - this.slots.length + this.free.length;
    const stride =
      total > capacity ? Math.ceil(total / Math.max(1, capacity)) : 1;
    const scatter = cfg.scatter;
    const particleSize = Math.max(0.6, cfg.particleSize);
    let cellIndex = 0;
    for (let gy = 0; gy < rows; gy++) {
      for (let gx = 0; gx < cols; gx++) {
        const ci = cellIndex++;
        if (ci % stride !== 0) continue;
        const p = this.acquireSlot();
        if (!p) return;
        const seed = ((ci * 9301 + 49297) % 233280) / 233280;
        const depth = 0.45 + (((ci * 233 + 97) % 1000) / 1000) * 0.9;
        const ox = gx * step + step / 2;
        const oy = gy * step + step / 2;
        const angle = seed * Math.PI * 2;
        const distance = scatter * (0.35 + depth * 0.75);
        const startX =
          r.x +
          ox +
          Math.cos(angle) * distance +
          (depth - 0.5) * scatter * 0.55;
        const startY =
          r.y + oy + Math.sin(angle) * distance + (seed - 0.5) * scatter * 0.55;
        p.ox = ox;
        p.oy = oy;
        p.seed = seed;
        p.depth = depth;
        p.delay = seed * Math.max(0, cfg.stagger);
        p.targetAlpha = 1;
        p.size = Math.max(0.6, particleSize * (0.75 + p.targetAlpha * 0.45));
        p.vx = 0;
        p.vy = 0;
        if (!keepPositions) {
          p.x = startX;
          p.y = startY;
        } else {
          p.x = r.x + ox;
          p.y = r.y + oy;
        }
        p.startX = startX;
        p.startY = startY;
        p.sprite.scaleX = p.size / WHITE_TEX_SIZE;
        p.sprite.scaleY = p.size / WHITE_TEX_SIZE;
        p.sprite.tint = r.tint;
        p.sprite.alpha = keepPositions ? 1 : 0.35;
        span.particles.push(p);
      }
    }
  }
  private rebuildSpan(
    span: Span,
    r: BlockRectInfo,
    cfg: BlockParticleConfig,
  ): void {
    for (const p of span.particles) {
      p.sprite.alpha = 0;
      this.free.push(p);
    }
    span.w = r.w;
    span.h = r.h;
    span.gridSize = cfg.gridSize;
    span.skipGather = true; // 重建就位，不做散开动画
    span.gatherStart = 0;
    this.populateSpan(span, r, cfg, true);
  }
  private remapSpan(span: Span, r: BlockRectInfo): void {
    const old = span.curRect;
    const oldW = old && old.w > 0 ? old.w : r.w;
    const oldH = old && old.h > 0 ? old.h : r.h;
    const sx = r.w / oldW;
    const sy = r.h / oldH;
    for (const p of span.particles) {
      p.ox *= sx;
      p.oy *= sy;
      if (!span.skipGather && old) {
        p.startX = r.x + (p.startX - old.x) * sx;
        p.startY = r.y + (p.startY - old.y) * sy;
      }
    }
    span.w = r.w;
    span.h = r.h;
  }
  private burstSpan(
    span: Span,
    r: BlockRectInfo,
    cfg: BlockParticleConfig,
    now: number,
  ): void {
    if (cfg.burstStrength <= 0) return;
    const scatter = cfg.burstStrength;
    for (const p of span.particles) {
      const targetX = r.x + p.ox;
      const targetY = r.y + p.oy;
      const angle = p.seed * Math.PI * 2;
      const distance = scatter * (0.35 + p.depth * 0.75);
      p.startX =
        targetX + Math.cos(angle) * distance + (p.depth - 0.5) * scatter * 0.55;
      p.startY =
        targetY + Math.sin(angle) * distance + (p.seed - 0.5) * scatter * 0.55;
      p.x = p.startX;
      p.y = p.startY;
    }
    span.skipGather = false;
    span.gatherStart = now;
  }
  private releaseSpanToDying(span: Span, cfg: BlockParticleConfig): void {
    const spread = Math.max(20, cfg.burstStrength * 0.5);
    for (const p of span.particles) {
      if (p.dying) continue;
      p.dying = true;
      const angle = p.seed * Math.PI * 2;
      const strength = spread * (0.3 + p.depth * 0.7) * 0.06;
      p.vx = Math.cos(angle) * strength;
      p.vy = Math.sin(angle) * strength;
      this.dying.push(p);
    }
    span.particles.length = 0;
  }
}
