import { Container, Graphics, Text, FillGradient } from "pixi.js";
import type {
  HighlightTone,
  HighlightToneStyles,
  KeyboardConfig,
  KeyLabel,
} from "../types";
import type { KeyboardLayout } from "./KeyboardLayoutCalculator";
import {
  KeyboardLayoutCalculator,
  isBlackKey,
} from "./KeyboardLayoutCalculator";
import { midiToNoteName, midiToPitchClass } from "../constants";
import type { PianoThemeColors } from "../config/pianoThemes";
import {
  hexToRgba,
  lightenColor,
  darkenColor,
  isValidHexColor,
} from "@/helpers/color";
export interface RenderContext {
  layout: KeyboardLayout;
  kb: KeyboardConfig;
  colors: PianoThemeColors;
  width: number;
  height: number;
  from: number;
  to: number;
  midiToX: (midi: number) => number;
  effectiveLabel: KeyLabel | null;
}
const LABEL_FONT_FAMILY =
  "Inter, system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
interface LabelMetrics {
  fontSize: number;
  letterSpacing: number;
  y: number;
}
export class KeyGraphicsFactory {
  static createWhiteKeyGradient(
    x: number,
    y: number,
    h: number,
    baseColor: string,
    lightAmount: number,
    darkAmount: number,
  ): FillGradient {
    const gradient = new FillGradient({
      start: { x, y },
      end: { x, y: y + h },
    });
    if (!isValidHexColor(baseColor)) {
      gradient.addColorStop(0, baseColor);
      gradient.addColorStop(1, baseColor);
      return gradient;
    }
    const lighter = lightenColor(baseColor, lightAmount);
    const darker = darkenColor(baseColor, darkAmount);
    gradient.addColorStop(0, lighter);
    gradient.addColorStop(0.85, baseColor);
    gradient.addColorStop(1, darker);
    return gradient;
  }
  static createBlackKeyGradient(
    x: number,
    y: number,
    h: number,
    baseColor: string,
    lightAmount: number,
    darkAmount: number,
  ): FillGradient {
    const gradient = new FillGradient({
      start: { x, y },
      end: { x, y: y + h },
    });
    if (!isValidHexColor(baseColor)) {
      gradient.addColorStop(0, baseColor);
      gradient.addColorStop(1, baseColor);
      return gradient;
    }
    const lighter = lightenColor(baseColor, lightAmount);
    const darker = darkenColor(baseColor, darkAmount);
    gradient.addColorStop(0, lighter);
    gradient.addColorStop(0.15, baseColor);
    gradient.addColorStop(1, darker);
    return gradient;
  }
  static createLabelText(
    text: string,
    fontSize: number,
    fill: string,
    letterSpacing: number,
    x: number,
    y: number,
    maxWidth?: number,
  ): Text {
    const txt = new Text({
      text,
      style: {
        fontSize,
        fontFamily: LABEL_FONT_FAMILY,
        fontWeight: "600",
        fill,
        letterSpacing,
      },
    });
    if (maxWidth !== undefined && txt.width > maxWidth && txt.width > 0) {
      txt.scale.x = maxWidth / txt.width;
    }
    txt.x = x;
    txt.y = y;
    txt.anchor.set(0.5, 1);
    return txt;
  }
  static whiteLabelMetrics(layout: KeyboardLayout): LabelMetrics {
    return {
      fontSize: Math.max(11, Math.min(16, layout.whiteKeyWidth * 0.26)),
      letterSpacing: 0.5,
      y: layout.height - 8,
    };
  }
  static blackLabelMetrics(layout: KeyboardLayout): LabelMetrics {
    return {
      fontSize: Math.max(9, Math.min(13, layout.blackKeyWidth * 0.3)),
      letterSpacing: 0.3,
      y: layout.blackKeyHeight - 6,
    };
  }
  static fitLabelForWidth(
    midi: number,
    mode: KeyboardConfig["keyLabel"],
    keyWidth: number,
  ): string | null {
    const label = KeyboardLayoutCalculator.labelFor(midi, mode);
    if (!label) return null;
    if (mode === "note" && keyWidth < 22) {
      return midiToPitchClass(midi);
    }
    return label;
  }
  static drawWhiteKeyLayer(container: Container, ctx: RenderContext): void {
    const { layout, kb, colors, width, height } = ctx;
    const whiteG = new Graphics();
    for (let i = 0; i < layout.whiteKeys.length; i++) {
      const x = i * layout.whiteKeyWidth;
      const w = layout.whiteKeyWidth;
      const gradient = KeyGraphicsFactory.createWhiteKeyGradient(
        x,
        0,
        height,
        colors.whiteKeyColor,
        colors.whiteGradientLight,
        colors.whiteGradientDark,
      );
      whiteG.roundRect(x, 0, w, height, kb.keyCornerRadius);
      whiteG.fill(gradient);
      if (kb.keyBorderWidth > 0) {
        whiteG.roundRect(x, 0, w, height, kb.keyCornerRadius);
        whiteG.stroke({
          color: colors.keyBorderColor,
          width: kb.keyBorderWidth,
        });
      }
    }
    container.addChild(whiteG);
    if (kb.separatorEnabled && kb.separatorThickness > 0) {
      const sepG = new Graphics();
      const y = height - kb.separatorThickness / 2;
      sepG.moveTo(0, y);
      sepG.lineTo(width, y);
      sepG.stroke({
        color: colors.separatorColor,
        width: kb.separatorThickness,
      });
      container.addChild(sepG);
    }
    const effectiveLabel = ctx.effectiveLabel;
    if (effectiveLabel) {
      const {
        fontSize,
        letterSpacing,
        y: labelY,
      } = KeyGraphicsFactory.whiteLabelMetrics(layout);
      for (let i = 0; i < layout.whiteKeys.length; i++) {
        const midi = layout.whiteKeys[i];
        const label = KeyboardLayoutCalculator.labelFor(midi, effectiveLabel);
        if (!label) continue;
        const x = (i + 0.5) * layout.whiteKeyWidth;
        container.addChild(
          KeyGraphicsFactory.createLabelText(
            label,
            fontSize,
            colors.labelColor,
            letterSpacing,
            x,
            labelY,
            layout.whiteKeyWidth * 0.86,
          ),
        );
        const noteName = midiToNoteName(midi);
        if (
          noteName &&
          noteName.startsWith("C") &&
          !noteName.includes("#") &&
          !noteName.includes("b")
        ) {
          const dotRadius = Math.max(2.5, layout.whiteKeyWidth * 0.05);
          const dotY = labelY - fontSize - 10;
          const dotG = new Graphics();
          dotG.circle(x, dotY, dotRadius);
          dotG.fill({ color: colors.tonicDotColor });
          container.addChild(dotG);
        }
      }
    }
  }
  static drawBlackKeyLayer(container: Container, ctx: RenderContext): void {
    const { layout, kb, colors, from, to, midiToX } = ctx;
    const blackG = new Graphics();
    for (let m = from; m <= to; m++) {
      if (!isBlackKey(m)) continue;
      const cx = midiToX(m);
      const bx = cx - layout.blackKeyWidth / 2;
      const bw = layout.blackKeyWidth;
      const bh = layout.blackKeyHeight;
      const gradient = KeyGraphicsFactory.createBlackKeyGradient(
        bx,
        0,
        bh,
        colors.blackKeyColor,
        colors.blackGradientLight,
        colors.blackGradientDark,
      );
      blackG.roundRect(bx, 0, bw, bh, kb.keyCornerRadius);
      blackG.fill(gradient);
    }
    container.addChild(blackG);
    const effectiveLabel = ctx.effectiveLabel;
    if (effectiveLabel) {
      const {
        fontSize,
        letterSpacing,
        y: labelY,
      } = KeyGraphicsFactory.blackLabelMetrics(layout);
      for (let m = from; m <= to; m++) {
        if (!isBlackKey(m)) continue;
        const label = KeyGraphicsFactory.fitLabelForWidth(
          m,
          effectiveLabel,
          layout.blackKeyWidth,
        );
        if (!label) continue;
        const bx = midiToX(m);
        container.addChild(
          KeyGraphicsFactory.createLabelText(
            label,
            fontSize,
            colors.blackLabelColor,
            letterSpacing,
            bx,
            labelY,
            layout.blackKeyWidth * 0.86,
          ),
        );
      }
    }
  }
  static drawWhiteHighlight(
    g: Graphics,
    ctx: RenderContext,
    highlights: ReadonlyMap<number, HighlightTone>,
    toneStyles: HighlightToneStyles,
  ): Text[] {
    const texts: Text[] = [];
    const { layout, kb, colors, height } = ctx;
    const overlayAlpha = colors.pressedOverlayAlpha;
    const effectiveLabel = ctx.effectiveLabel;
    const whiteMetrics = effectiveLabel
      ? KeyGraphicsFactory.whiteLabelMetrics(layout)
      : null;
    for (let i = 0; i < layout.whiteKeys.length; i++) {
      const midi = layout.whiteKeys[i];
      const tone = highlights.get(midi);
      if (!tone) continue;
      const style = toneStyles[tone];
      const pressedColor = style.fill;
      const pressedLabelColor = style.label;
      const x = i * layout.whiteKeyWidth;
      const w = layout.whiteKeyWidth;
      g.roundRect(x, 0, w, height, kb.keyCornerRadius);
      g.fill({ color: hexToRgba(pressedColor, overlayAlpha) });
      // 深色描边：相邻 pressed 白键/黑键之间划清边界
      g.stroke({ color: hexToRgba("#000000", 0.25), width: 1 });
      const glowH = Math.min(24, height * 0.15);
      const glowGrad = new FillGradient({
        start: { x, y: 0 },
        end: { x, y: glowH },
      });
      glowGrad.addColorStop(0, hexToRgba(pressedColor, overlayAlpha * 0.55));
      glowGrad.addColorStop(1, hexToRgba(pressedColor, 0));
      g.roundRect(x, 0, w, glowH, kb.keyCornerRadius);
      g.fill(glowGrad);
      if (effectiveLabel && whiteMetrics) {
        const label = KeyGraphicsFactory.fitLabelForWidth(
          midi,
          effectiveLabel,
          w,
        );
        if (label) {
          texts.push(
            KeyGraphicsFactory.createLabelText(
              label,
              whiteMetrics.fontSize,
              pressedLabelColor,
              whiteMetrics.letterSpacing,
              x + w / 2,
              whiteMetrics.y,
              w * 0.86,
            ),
          );
        }
      }
    }
    return texts;
  }
  static drawBlackHighlight(
    g: Graphics,
    ctx: RenderContext,
    highlights: ReadonlyMap<number, HighlightTone>,
    toneStyles: HighlightToneStyles,
  ): Text[] {
    const texts: Text[] = [];
    const { layout, kb, colors, from, to, midiToX } = ctx;
    const overlayAlpha = colors.pressedOverlayAlpha;
    const effectiveLabel = ctx.effectiveLabel;
    const blackMetrics = effectiveLabel
      ? KeyGraphicsFactory.blackLabelMetrics(layout)
      : null;
    for (let m = from; m <= to; m++) {
      if (!isBlackKey(m)) continue;
      const tone = highlights.get(m);
      if (!tone) continue;
      const style = toneStyles[tone];
      const pressedColor = style.fill;
      const pressedLabelColor = style.label;
      const cx = midiToX(m);
      const bx = cx - layout.blackKeyWidth / 2;
      const bw = layout.blackKeyWidth;
      const bh = layout.blackKeyHeight;
      g.roundRect(bx, 0, bw, bh, kb.keyCornerRadius);
      g.fill({ color: hexToRgba(pressedColor, overlayAlpha) });
      // 浅色描边：pressed 黑键从 pressed 白键底色中分离出来
      g.stroke({ color: hexToRgba("#FFFFFF", 0.4), width: 1.5 });
      const glowH = Math.min(16, bh * 0.2);
      const glowGrad = new FillGradient({
        start: { x: bx, y: 0 },
        end: { x: bx, y: glowH },
      });
      glowGrad.addColorStop(0, hexToRgba(pressedColor, overlayAlpha * 0.55));
      glowGrad.addColorStop(1, hexToRgba(pressedColor, 0));
      g.roundRect(bx, 0, bw, glowH, kb.keyCornerRadius);
      g.fill(glowGrad);
      if (effectiveLabel && blackMetrics) {
        const label = KeyGraphicsFactory.fitLabelForWidth(
          m,
          effectiveLabel,
          bw,
        );
        if (label) {
          texts.push(
            KeyGraphicsFactory.createLabelText(
              label,
              blackMetrics.fontSize,
              pressedLabelColor,
              blackMetrics.letterSpacing,
              cx,
              blackMetrics.y,
              bw * 0.86,
            ),
          );
        }
      }
    }
    return texts;
  }
}
