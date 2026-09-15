import type { Container, Renderer } from "pixi.js";
import type { KeyboardConfig, KeyLabel } from "../types";
import { midiToNoteName } from "../constants";
import {
  KeyboardLayoutCalculator,
  isBlackKey,
  isWhiteKey,
  type KeyboardLayout,
} from "./KeyboardLayoutCalculator";
import { getThemeColors, type PianoThemeColors } from "../config/pianoThemes";
import { readDaisyUiColor } from "@/helpers/color";
import { KeyGraphicsFactory, type RenderContext } from "./KeyGraphicsFactory";
import { KeyboardLayerManager } from "./KeyboardLayerManager";
import { createLogger } from "@/utils/logger";
const logger = createLogger("KeyboardRenderer");
export { isBlackKey, isWhiteKey, KeyboardLayout };
export class KeyboardRenderer {
  private container: Container | null = null;
  private renderer: Renderer | null = null;
  private config: KeyboardConfig | null = null;
  private width = 0;
  private height = 0;
  private from = 21;
  private to = 108;
  private activeNotes = new Set<number>();
  private _cachedLayout: KeyboardLayout | null = null;
  private _midiToIndex = new Map<number, number>();
  private _staticCacheDirty = true;
  private _highlightDirty = true;
  private _cachedColors: PianoThemeColors | null = null;
  private _frameCount = 0;
  private layerManager = new KeyboardLayerManager();
  private _resolveColors(kb: KeyboardConfig): PianoThemeColors {
    const daisyPrimary = readDaisyUiColor("--p");
    const daisyPrimaryContent = readDaisyUiColor("--pc");
    const tc = getThemeColors(kb.theme);
    if (tc) {
      return {
        ...tc,
        pressedKeyColor: daisyPrimary ?? tc.pressedKeyColor,
        pressedLabelColor: daisyPrimaryContent ?? tc.pressedLabelColor,
        separatorColor: daisyPrimary ?? tc.separatorColor,
      };
    }
    return {
      whiteKeyColor: kb.whiteKeyColor,
      blackKeyColor: kb.blackKeyColor,
      pressedKeyColor: daisyPrimary ?? kb.pressedKeyColor,
      pressedLabelColor: daisyPrimaryContent ?? "#FFFFFF",
      keyBorderColor: kb.keyBorderColor,
      separatorColor: daisyPrimary ?? kb.separatorColor,
      labelColor: "#4a4a4a",
      blackLabelColor: "rgba(255, 255, 255, 1)",
      tonicDotColor: "#9ca3af",
      pressedOverlayAlpha: 1,
      whiteGradientLight: 0.02,
      whiteGradientDark: 0.04,
      blackGradientLight: 0.08,
      blackGradientDark: 0.03,
    };
  }
  private _getEffectiveLabel(kb: KeyboardConfig): KeyLabel | null {
    if (kb.keyLabel === "none" && !kb.showNoteNames) return null;
    return kb.showNoteNames && kb.keyLabel === "none" ? "note" : kb.keyLabel;
  }
  init(container: Container, renderer: Renderer, config: KeyboardConfig): void {
    if (!container || !renderer) return;
    this.container = container;
    this.renderer = renderer;
    this.config = config;
    this._staticCacheDirty = true;
    this._highlightDirty = true;
    this.layerManager.setup(container, renderer);
    this.applyRangeFromConfig();
  }
  setKeyboardConfig(kb: KeyboardConfig): void {
    this.config = kb;
    this.applyRangeFromConfig();
    this.invalidateLayout();
  }
  private applyRangeFromConfig(): void {
    if (!this.config) return;
    const range = KeyboardLayoutCalculator.rangeFromConfig(this.config);
    this.from = range.from;
    this.to = range.to;
  }
  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.layerManager.resize(width, height, Math.max(1, dpr));
    this._staticCacheDirty = true;
    if (this.config) {
      const range = KeyboardLayoutCalculator.rangeForWidth(width, this.config);
      this.from = range.from;
      this.to = range.to;
    }
    this.invalidateLayout();
  }
  setRange(from: number, to: number): void {
    this.from = from;
    this.to = to;
    this.invalidateLayout();
  }
  getVisibleRange(): { from: number; to: number } {
    return { from: this.from, to: this.to };
  }
  private rebuildLayout(): void {
    const blackKeyHeightRatio = this.config?.blackKeyHeightRatio;
    this._cachedLayout = KeyboardLayoutCalculator.calculateLayout(
      this.width,
      this.height,
      this.from,
      this.to,
      blackKeyHeightRatio,
    );
    this._midiToIndex = KeyboardLayoutCalculator.buildMidiToIndex(
      this.from,
      this.to,
    );
  }
  private getLayout(): KeyboardLayout {
    if (!this._cachedLayout) this.rebuildLayout();
    return this._cachedLayout!;
  }
  invalidateLayout(): void {
    this._cachedLayout = null;
    this._staticCacheDirty = true;
    this._highlightDirty = true;
  }
  midiToX(midi: number): number {
    const layout = this.getLayout();
    return KeyboardLayoutCalculator.midiToX(midi, layout, this._midiToIndex);
  }
  xToMidi(x: number, y?: number): number | null {
    const layout = this.getLayout();
    return KeyboardLayoutCalculator.xToMidi(x, layout, y);
  }
  highlightNote(midi: number): void {
    if (this.activeNotes.has(midi)) return;
    this.activeNotes.add(midi);
    this._highlightDirty = true;
    logger.debug(
      `[DEBUG-kbbug] highlightNote midi=${midi} → _highlightDirty=true _staticCacheDirty=${this._staticCacheDirty} _cachedColors=${!!this._cachedColors}`,
    );
  }
  clearHighlight(midi: number): void {
    if (!this.activeNotes.delete(midi)) return;
    this._highlightDirty = true;
  }
  clearAllHighlights(): void {
    if (this.activeNotes.size === 0) return;
    this.activeNotes.clear();
    this._highlightDirty = true;
  }
  getActiveNotes(): number[] {
    return Array.from(this.activeNotes);
  }
  getRangeText(): string {
    return `${midiToNoteName(this.from)} - ${midiToNoteName(this.to)}`;
  }
  render(): void {
    if (!this.container || !this.renderer || !this.config) {
      logger.warn(
        `[DEBUG-kbbug] render SKIP missing: container=${!!this.container} renderer=${!!this.renderer} config=${!!this.config}`,
      );
      return;
    }
    const kb = this.config;
    const layout = this.getLayout();
    this._frameCount++;
    logger.debug(
      `[DEBUG-kbbug] render ENTER #${this._frameCount} sD=${this._staticCacheDirty} hD=${this._highlightDirty} cc=${!!this._cachedColors} vis=${kb.visible} w=${this.width} h=${this.height}`,
    );
    if (!kb.visible) {
      this.layerManager.setVisible(false);
      if (this._highlightDirty) {
        this.layerManager.clearAllHighlights();
        this._highlightDirty = false;
      }
      logger.debug(`[DEBUG-kbbug] render SKIP kb.visible=false`);
      return;
    }
    if (this._staticCacheDirty) {
      this._cachedColors = this._resolveColors(kb);
      const ctx: RenderContext = {
        layout,
        kb,
        colors: this._cachedColors,
        width: this.width,
        height: this.height,
        from: this.from,
        to: this.to,
        midiToX: (m) => this.midiToX(m),
        effectiveLabel: this._getEffectiveLabel(kb),
      };
      logger.debug(
        `[DEBUG-kbbug] render REBUILD static w=${this.width} h=${this.height} from=${this.from} to=${this.to} whiteKeys=${layout.whiteKeys.length}`,
      );
      this.layerManager.rebuildStaticLayer("white", (c) =>
        KeyGraphicsFactory.drawWhiteKeyLayer(c, ctx),
      );
      this.layerManager.rebuildStaticLayer("black", (c) =>
        KeyGraphicsFactory.drawBlackKeyLayer(c, ctx),
      );
      this._staticCacheDirty = false;
      logger.debug(
        `[DEBUG-kbbug] render after REBUILD spriteState=${this.layerManager.getDebugSpriteState()}`,
      );
    }
    this.layerManager.setVisible(true);
    if (this._highlightDirty && this._cachedColors) {
      logger.debug(
        `[DEBUG-kbbug] render HIGHLIGHT dirty activeNotes=${this.activeNotes.size}`,
      );
      this.renderHighlightLayer(layout, kb, this._cachedColors);
      this._highlightDirty = false;
      logger.debug(
        `[DEBUG-kbbug] render after HIGHLIGHT spriteState=${this.layerManager.getDebugSpriteState()}`,
      );
    } else if (this._highlightDirty && !this._cachedColors) {
      logger.warn(
        `[DEBUG-kbbug] render HIGHLIGHT SKIP: _highlightDirty=true but _cachedColors=null`,
      );
    }
  }
  private renderHighlightLayer(
    layout: KeyboardLayout,
    kb: KeyboardConfig,
    colors: PianoThemeColors,
  ): void {
    this.layerManager.clearAllHighlights();
    if (this.activeNotes.size === 0) return;
    const ctx: RenderContext = {
      layout,
      kb,
      colors,
      width: this.width,
      height: this.height,
      from: this.from,
      to: this.to,
      midiToX: (m) => this.midiToX(m),
      effectiveLabel: this._getEffectiveLabel(kb),
    };
    const whiteG = this.layerManager.getHighlightGraphics("white");
    if (whiteG) {
      const texts = KeyGraphicsFactory.drawWhiteHighlight(
        whiteG,
        ctx,
        this.activeNotes,
      );
      for (const t of texts) this.layerManager.addHighlightText("white", t);
    }
    const blackG = this.layerManager.getHighlightGraphics("black");
    if (blackG) {
      const texts = KeyGraphicsFactory.drawBlackHighlight(
        blackG,
        ctx,
        this.activeNotes,
      );
      for (const t of texts) this.layerManager.addHighlightText("black", t);
    }
  }
  getKeyboardHeight(): number {
    return this.height;
  }
  getWhiteKeyWidth(): number {
    return this.getLayout().whiteKeyWidth;
  }
  dispose(): void {
    this.layerManager.dispose();
    this._cachedColors = null;
    this.container = null;
    this.renderer = null;
  }
}
