import { Container, Graphics } from "pixi.js";
import { OutlineFilter, GlowFilter } from "pixi-filters";
import type { AuraConfig, ParticleConfig } from "../types";
import { noteToColor, type CustomColors } from "./NoteColorMapper";
import type { KeyboardRenderer } from "./KeyboardRenderer";
import type { NoteBlock } from "./NoteBlockPool";
import {
  NoteBlockParticleField,
  type BlockRectInfo,
  type PointerState,
} from "./NoteBlockParticleField";
const BLACK_KEY_CLASSES = new Set([1, 3, 6, 8, 10]);
export const BLACK_KEY_WIDTH_RATIO = 0.6;
export function isBlackKey(midi: number): boolean {
  return BLACK_KEY_CLASSES.has(((midi % 12) + 12) % 12);
}
function brightenColor(hex: string, ratio: number): string {
  const h = hex.replace("#", "").padEnd(6, "0");
  const r = parseInt(h.slice(0, 2), 16) || 0;
  const g = parseInt(h.slice(2, 4), 16) || 0;
  const b = parseInt(h.slice(4, 6), 16) || 0;
  const br = Math.round(r + (255 - r) * ratio);
  const bg = Math.round(g + (255 - g) * ratio);
  const bb = Math.round(b + (255 - b) * ratio);
  return `#${br.toString(16).padStart(2, "0")}${bg.toString(16).padStart(2, "0")}${bb.toString(16).padStart(2, "0")}`;
}
function hexToNumber(hex: string): number {
  const h = hex.replace("#", "").padEnd(6, "0");
  return parseInt(h.slice(0, 6), 16);
}
export class NoteBlockRenderer {
  private auraOuterLayer: Graphics = new Graphics();
  private auraInnerLayer: Graphics = new Graphics();
  private auraBaseLayer: Graphics = new Graphics();
  private outlineFilter: OutlineFilter = new OutlineFilter({
    thickness: 0,
    color: 0xffffff,
    alpha: 0,
    knockout: true,
  });
  private glowFilter: GlowFilter = new GlowFilter({
    distance: 0,
    outerStrength: 4,
    color: 0xffffff,
    alpha: 0,
    knockout: true,
  });
  private blocksGraphics: Graphics = new Graphics();
  private hitLineGraphics: Graphics = new Graphics();
  private particleField = new NoteBlockParticleField();
  private particleEnabledLast = false;
  private rectBuffer: BlockRectInfo[] = [];

  private tintOf(hex: string): number {
    let n = this.tintCache.get(hex);
    if (n === undefined) {
      n = hexToNumber(hex);
      this.tintCache.set(hex, n);
    }
    return n;
  }
  /** 帧内 tint 缓存：同一帧里色值高度重复（12 音级 × 触发态），避免重复解析 hex */
  private tintCache = new Map<string, number>();
  /** 帧内 brighten 结果缓存，同理避免重复字符串运算 */
  private brightenCache = new Map<string, string>();
  private auraBlocks: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
  }> = [];
  private pointer: PointerState = { x: 0, y: 0, active: false };
  renderTimeMs: number | null = null;
  constructor(
    private readonly getParticleConfig: () => ParticleConfig | null,
    private readonly getAuraConfig: () => AuraConfig | null,
    private readonly getKeyboardRenderer: () => KeyboardRenderer | null,
    private readonly getWidth: () => number,
    private readonly getHeight: () => number,
    private readonly getActive: () => NoteBlock[],
    private readonly getTriggeredSet: () => Set<number>,
  ) {}
  init(container: Container): void {
    container.addChild(
      this.auraOuterLayer,
      this.auraInnerLayer,
      this.auraBaseLayer,
      this.blocksGraphics,
      this.particleField.view,
      this.hitLineGraphics,
    );
  }
  setPointer(x: number, y: number, active: boolean): void {
    this.pointer.x = x;
    this.pointer.y = y;
    this.pointer.active = active;
  }
  render(): void {
    const p = this.getParticleConfig();
    const auraCfg = this.getAuraConfig();
    const keyboardRenderer = this.getKeyboardRenderer();
    if (!p || !keyboardRenderer) return;
    const width = this.getWidth();
    const height = this.getHeight();
    const active = this.getActive();
    this.blocksGraphics.clear();
    this.hitLineGraphics.clear();
    this.auraOuterLayer.clear();
    this.auraInnerLayer.clear();
    this.auraBaseLayer.clear();
    if (p.hitLine.visible) {
      this.hitLineGraphics.moveTo(0, height - p.hitLine.thickness / 2);
      this.hitLineGraphics.lineTo(width, height - p.hitLine.thickness / 2);
      this.hitLineGraphics.stroke({
        color: p.hitLine.color,
        width: p.hitLine.thickness,
      });
    }
    const whiteKeyWidth = keyboardRenderer.getWhiteKeyWidth();
    const blackKeyWidth = whiteKeyWidth * BLACK_KEY_WIDTH_RATIO;
    const customColors: CustomColors = p.customColors;
    const triggeredSet = this.getTriggeredSet();
    const time = this.renderTimeMs ?? performance.now();
    const auraBlocks = this.auraBlocks;
    auraBlocks.length = 0;
    this.tintCache.clear();
    this.brightenCache.clear();
    const needAura = auraCfg?.enabled ?? false;
    const particleModeAny = p.blockParticle?.enabled ?? false;
    for (const b of active) {
      const isBlack = isBlackKey(b.midi);
      const blockWidth = isBlack ? blackKeyWidth * 0.9 : whiteKeyWidth * 0.85;
      const x = keyboardRenderer.midiToX(b.midi) - blockWidth / 2;
      const h = b.height <= 0 ? blockWidth : b.height;
      const y = b.y - h;
      const baseColor = noteToColor(
        b.midi,
        p.colorScheme,
        b.hand,
        customColors,
      );
      const isTriggered =
        b.trackIndex >= 0 ? b.triggered && !b.ended : triggeredSet.has(b.midi);
      let color = baseColor;
      if (isTriggered) {
        let bright = this.brightenCache.get(baseColor);
        if (bright === undefined) {
          bright = brightenColor(baseColor, 0.4);
          this.brightenCache.set(baseColor, bright);
        }
        color = bright;
      }
      if (particleModeAny) {
        this.rectBuffer.push({
          block: b,
          x,
          y,
          w: blockWidth,
          h,
          tint: this.tintOf(color),
          triggered: isTriggered,
        });
      } else {
        if (p.cornerRadius > 0) {
          this.blocksGraphics.roundRect(x, y, blockWidth, h, p.cornerRadius);
        } else {
          this.blocksGraphics.rect(x, y, blockWidth, h);
        }
        this.blocksGraphics.fill({ color, alpha: p.opacity });
      }
      if (needAura && auraCfg) {
        const applyAura =
          auraCfg.target === "all" ||
          (auraCfg.target === "triggered" && isTriggered);
        if (applyAura) {
          auraBlocks.push({ x, y, w: blockWidth, h, color });
        }
      }
    }
    if (particleModeAny) {
      const cfg = p.blockParticle;
      this.particleField.setGlow(cfg.glow);
      this.particleField.view.alpha = p.opacity;
      this.particleField.update(
        this.rectBuffer,
        cfg,
        this.pointer,
        time,
        width,
      );
    } else if (this.particleEnabledLast) {
      this.particleField.clear(p.blockParticle, true);
    }
    this.particleEnabledLast = particleModeAny;
    this.rectBuffer.length = 0;
    if (auraBlocks.length > 0 && auraCfg) {
      this.auraOuterLayer.filters = [this.glowFilter];
      this.auraInnerLayer.filters = [this.outlineFilter];
      this.renderAuraLayers(auraBlocks, p.cornerRadius, time, auraCfg);
    } else {
      this.auraOuterLayer.filters = null;
      this.auraInnerLayer.filters = null;
    }
  }
  private easeOut(t: number): number {
    return 1 - (1 - t) * (1 - t);
  }
  private glowProgress(t: number, valley: number, peak: number): number {
    if (t < 0.2) return valley;
    if (t < 0.5) {
      const p = (t - 0.2) / 0.3;
      return valley + (peak - valley) * this.easeOut(p);
    }
    if (t < 0.8) {
      const p = (t - 0.5) / 0.3;
      return peak - (peak - valley) * this.easeOut(p);
    }
    return valley;
  }
  private renderAuraLayers(
    blocks: Array<{
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
    }>,
    cornerRadius: number,
    time: number,
    cfg: AuraConfig,
  ): void {
    const p = cfg.padding;
    const auraR = p + cornerRadius;
    const animMs = cfg.duration * 1000;
    const pulseT = (time % animMs) / animMs;
    const innerA = cfg.innerOpacity / 100;
    const outerA = cfg.outerOpacity / 100;
    const isGlow = cfg.style === "glow";
    let outerDistance: number;
    let outerAlpha: number;
    let innerThickness: number;
    let innerAlpha: number;
    if (isGlow) {
      outerDistance = this.glowProgress(
        pulseT,
        cfg.outerBlur,
        cfg.glowAfterPeakBlur,
      );
      outerAlpha = this.glowProgress(
        pulseT,
        outerA,
        cfg.glowAfterPeakOpacity / 100,
      );
      innerThickness = this.glowProgress(
        pulseT,
        cfg.innerBlur,
        cfg.glowPeakBlur,
      );
      innerAlpha = this.glowProgress(pulseT, innerA, cfg.glowPeakOpacity / 100);
    } else {
      outerDistance = cfg.outerBlur;
      outerAlpha = outerA;
      innerThickness = cfg.innerBlur;
      innerAlpha = innerA;
    }
    const auraColorHex = cfg.primaryColor ?? "#ffffff";
    const auraColorNum = this.tintOf(auraColorHex);
    this.glowFilter.distance = outerDistance;
    this.glowFilter.alpha = outerAlpha;
    this.glowFilter.color = auraColorNum;
    this.outlineFilter.thickness = innerThickness;
    this.outlineFilter.alpha = innerAlpha;
    this.outlineFilter.color = auraColorNum;
    const drawBlock = (
      gfx: Graphics,
      blk: (typeof blocks)[0],
      alpha: number,
    ) => {
      if (auraR > 0) {
        gfx.roundRect(
          blk.x - p,
          blk.y - p,
          blk.w + p * 2,
          blk.h + p * 2,
          auraR,
        );
      } else {
        gfx.rect(blk.x - p, blk.y - p, blk.w + p * 2, blk.h + p * 2);
      }
      gfx.fill({ color: blk.color, alpha });
    };
    for (const blk of blocks) {
      drawBlock(this.auraOuterLayer, blk, 1);
    }
    for (const blk of blocks) {
      drawBlock(this.auraInnerLayer, blk, 1);
    }
    for (const blk of blocks) {
      drawBlock(this.auraBaseLayer, blk, 1);
    }
  }
  dispose(): void {
    this.auraOuterLayer.destroy();
    this.auraInnerLayer.destroy();
    this.auraBaseLayer.destroy();
    this.outlineFilter.destroy();
    this.glowFilter.destroy();
    this.blocksGraphics.destroy();
    this.hitLineGraphics.destroy();
    this.particleField.dispose();
  }
}
