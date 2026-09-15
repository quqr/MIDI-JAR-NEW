import type { WaterfallPianoSettings } from "../types";
import { AdvancedBloomFilter, BackdropBlurFilter } from "pixi-filters";
import type { KeyboardRenderer } from "./KeyboardRenderer";
import type { NoteBlockSystem } from "./NoteBlockSystem";
import type { WaterfallLayers } from "./WaterfallEngine";
import {
  FluidSimulation,
  resolveConfig,
  type FluidSimulationConfig,
  type IFluidSimulation,
} from "@/engine/fluid";
import { SplatPerturbation } from "@/engine/fluid/FluidConfig";
import { noteToColor } from "./NoteColorMapper";
import { hexToRgbNorm, hslToRgbNorm } from "@/helpers/color";
import { PerlinNoise1D } from "@/utils/PerlinNoise1D";
import { createLogger } from "@/utils/logger";
const logger = createLogger("VisualEffectsManager");
const noise = new PerlinNoise1D();
function PerlinNoise1DRandomNumber(): number {
  return noise.noise(Math.random() * 1000);
}
function hasPerturbation(p: SplatPerturbation | undefined): boolean {
  if (!p) return false;
  return !!(
    (p.positionJitter && p.positionJitter > 0) ||
    (p.forceJitter && p.forceJitter > 0) ||
    (p.colorJitter && p.colorJitter > 0)
  );
}
const DEFAULT_SPLAT_VELOCITY = 90;
export interface VisualEffectsManagerDeps {
  keyboardRenderer: KeyboardRenderer;
  noteBlockSystem: NoteBlockSystem;
  getLayout: () => { width: number; height: number; keyboardHeight: number };
  onFluidActiveChange: (active: boolean) => void;
}
export class VisualEffectsManager {
  private deps: VisualEffectsManagerDeps;
  private settings: WaterfallPianoSettings | null = null;
  private fluidCanvas: HTMLCanvasElement | null = null;
  private layers: WaterfallLayers | null = null;
  private fluid: IFluidSimulation | null = null;
  private advancedBloomFilter: AdvancedBloomFilter | null = null;
  private backdropBlurFilter: BackdropBlurFilter | null = null;
  private fluidPaused = false;
  constructor(deps: VisualEffectsManagerDeps) {
    this.deps = deps;
  }
  init(
    settings: WaterfallPianoSettings,
    fluidCanvas: HTMLCanvasElement | null,
    layers: WaterfallLayers,
  ): void {
    this.settings = settings;
    this.fluidCanvas = fluidCanvas;
    this.layers = layers;
    this.maybeInitFluid();
    this.deps.onFluidActiveChange(
      settings.background.fluidEnabled &&
        !!this.fluid &&
        settings.background.fluidLayerPosition === "bottom",
    );
    this.applyEffects(settings);
  }
  setFluidCanvas(canvas: HTMLCanvasElement | null): void {
    this.fluidCanvas = canvas;
  }
  updateConfig(settings: WaterfallPianoSettings): void {
    const oldFluidEnabled =
      this.settings?.background.fluidEnabled ??
      settings.background.fluidEnabled;
    this.settings = settings;
    if (settings.background.fluidEnabled && !oldFluidEnabled) {
      this.maybeInitFluid();
      this.deps.onFluidActiveChange(
        !!this.fluid && settings.background.fluidLayerPosition === "bottom",
      );
      if (this.fluid) {
        this.fluid.resize();
      }
    } else if (
      !settings.background.fluidEnabled &&
      oldFluidEnabled &&
      this.fluid
    ) {
      this.fluid.destroy();
      this.fluid = null;
      this.deps.onFluidActiveChange(false);
    } else if (this.fluid && settings.background.fluidEnabled) {
      this.fluid.updateConfig(this.buildFluidConfig());
      this.deps.onFluidActiveChange(
        settings.background.fluidLayerPosition === "bottom",
      );
    }
    this.applyEffects(settings);
  }
  resize(): void {
    this.fluid?.resize();
  }
  update(dt?: number): void {
    if (!this.fluid) return;
    if (dt === undefined) {
      this.fluid.update();
    } else {
      this.fluid.updateWithDt(dt);
    }
    this.continuousSplat();
  }
  triggerNoteSplat(midi: number, velocity: number): void {
    if (!this.fluid) return;
    this.fluidSplat(midi, velocity);
    if (this.settings?.background.fluidParams.hitExplosion) {
      this.hitExplosionSplat(midi, velocity);
    }
  }
  setPaused(paused: boolean): void {
    this.fluidPaused = paused;
  }
  clear(): void {
    if (this.fluid) {
      this.fluid.destroy();
      this.fluid = null;
      this.maybeInitFluid();
      this.fluidPaused = true;
    }
  }
  isFluidActive(): boolean {
    return !!this.fluid && !this.fluidPaused;
  }
  dispose(): void {
    if (this.advancedBloomFilter) {
      this.advancedBloomFilter.destroy();
      this.advancedBloomFilter = null;
    }
    if (this.backdropBlurFilter) {
      this.backdropBlurFilter.destroy();
      this.backdropBlurFilter = null;
    }
    if (this.fluid) {
      this.fluid.destroy();
      this.fluid = null;
    }
    this.layers = null;
    this.fluidCanvas = null;
    this.settings = null;
    this.fluidPaused = false;
  }
  private buildFluidConfig(): Partial<FluidSimulationConfig> {
    if (!this.settings) return {};
    const bg = this.settings.background;
    return resolveConfig(bg.fluidQuality, bg.fluidStyle, bg.fluidParams);
  }
  private maybeInitFluid(): void {
    if (!this.settings) return;
    if (!this.settings.background.fluidEnabled) return;
    const config = this.buildFluidConfig();
    if (this.fluid || (config.SIM_RESOLUTION ?? 0) <= 0) return;
    const canvas = this.fluidCanvas;
    if (!canvas) {
      logger.warn("Fluid enabled but no fluid canvas provided");
      return;
    }
    try {
      this.fluid = new FluidSimulation(canvas, config);
      this.fluid.start();
    } catch (e) {
      logger.error({ err: e }, "Fluid initialization failed");
      this.fluid = null;
    }
  }
  private applyEffects(settings: WaterfallPianoSettings): void {
    if (!this.layers) return;
    const cfg = settings.effects;
    if (cfg.advancedBloomEnabled) {
      if (!this.advancedBloomFilter) {
        this.advancedBloomFilter = new AdvancedBloomFilter({
          threshold: cfg.advancedBloomThreshold,
          bloomScale: cfg.advancedBloomBloomScale,
          blur: cfg.advancedBloomBlur,
        });
      } else {
        this.advancedBloomFilter.threshold = cfg.advancedBloomThreshold;
        this.advancedBloomFilter.bloomScale = cfg.advancedBloomBloomScale;
        this.advancedBloomFilter.blur = cfg.advancedBloomBlur;
      }
      this.layers.waterfall.filters = this.composeWaterfallFilters(
        this.advancedBloomFilter,
      );
    } else if (this.advancedBloomFilter) {
      this.layers.waterfall.filters = this.composeWaterfallFilters(null);
      this.advancedBloomFilter.destroy();
      this.advancedBloomFilter = null;
    }
    if (cfg.backdropBlurEnabled) {
      if (!this.backdropBlurFilter) {
        this.backdropBlurFilter = new BackdropBlurFilter({
          strength: cfg.backdropBlurStrength,
        });
        this.layers.fluid.filters = [this.backdropBlurFilter];
      } else {
        this.backdropBlurFilter.strength = cfg.backdropBlurStrength;
      }
    } else if (this.backdropBlurFilter) {
      this.layers.fluid.filters = null;
      this.backdropBlurFilter.destroy();
      this.backdropBlurFilter = null;
    }
  }
  private composeWaterfallFilters(
    bloom: AdvancedBloomFilter | null,
  ): Array<AdvancedBloomFilter> | null {
    return bloom ? [bloom] : null;
  }
  private fluidSplat(midi: number, velocity = DEFAULT_SPLAT_VELOCITY): void {
    if (!this.layers) return;
    const { keyboardRenderer } = this.deps;
    const { width, height, keyboardHeight } = this.deps.getLayout();
    const pCfg = this.settings?.particles ?? null;
    const bCfg = this.settings?.background ?? null;
    let x = keyboardRenderer.midiToX(midi) / Math.max(1, width);
    let y = keyboardHeight / Math.max(1, height);
    let rgb: { r: number; g: number; b: number };
    const hue = bCfg?.fluidParams.splatColorHue;
    if (hue !== undefined && hue > 0) {
      const lightness = 0.4 + (velocity / 127) * 0.3;
      rgb = hslToRgbNorm(hue, 0.8, lightness);
    } else {
      const colorHex = noteToColor(
        midi,
        pCfg?.colorScheme ?? "pitch",
        undefined,
        pCfg?.customColors,
      );
      rgb = hexToRgbNorm(colorHex);
    }
    let dx = 0;
    let dy = 200;
    const perturbation = bCfg?.fluidParams.fluidSplatPerturbation;
    if (hasPerturbation(perturbation)) {
      if (perturbation!.positionJitter && perturbation!.positionJitter > 0) {
        x += PerlinNoise1DRandomNumber() * perturbation!.positionJitter * 0.02;
        y += PerlinNoise1DRandomNumber() * perturbation!.positionJitter * 0.02;
      }
      if (perturbation!.forceJitter && perturbation!.forceJitter > 0) {
        dx += PerlinNoise1DRandomNumber() * dy * perturbation!.forceJitter;
        dy += PerlinNoise1DRandomNumber() * dy * perturbation!.forceJitter;
      }
      if (perturbation!.colorJitter && perturbation!.colorJitter > 0) {
        rgb = {
          r: Math.max(
            0,
            rgb.r +
              PerlinNoise1DRandomNumber() * perturbation!.colorJitter * 0.15,
          ),
          g: Math.max(
            0,
            rgb.g +
              PerlinNoise1DRandomNumber() * perturbation!.colorJitter * 0.15,
          ),
          b: Math.max(
            0,
            rgb.b +
              PerlinNoise1DRandomNumber() * perturbation!.colorJitter * 0.15,
          ),
        };
      }
    }
    this.fluid!.splat(x, y, dx, dy, {
      r: rgb.r,
      g: rgb.g,
      b: rgb.b,
    });
  }
  private hitExplosionSplat(midi: number, _velocity: number): void {
    const pCfg = this.settings?.particles ?? null;
    const bCfg = this.settings?.background ?? null;
    if (!pCfg || !bCfg || !this.fluid) return;
    const { keyboardRenderer } = this.deps;
    const { width, height, keyboardHeight } = this.deps.getLayout();
    let x = keyboardRenderer.midiToX(midi) / Math.max(1, width);
    const y = keyboardHeight / Math.max(1, height);
    let rgb: { r: number; g: number; b: number };
    const hue = bCfg.fluidParams.splatColorHue;
    if (hue !== undefined && hue > 0) {
      rgb = hslToRgbNorm(hue, 0.9, 0.6);
    } else {
      const colorHex = noteToColor(
        midi,
        pCfg.colorScheme,
        undefined,
        pCfg.customColors,
      );
      rgb = hexToRgbNorm(colorHex);
    }
    let spread = pCfg.hitExplosionRadius ?? 0.03;
    let force = spread * 5000;
    let colorMul = 0.7;
    const p = bCfg.fluidParams.hitExplosionPerturbation;
    if (hasPerturbation(p)) {
      if (p!.positionJitter && p!.positionJitter > 0) {
        x += PerlinNoise1DRandomNumber() * p!.positionJitter * 0.02;
      }
      if (p!.forceJitter && p!.forceJitter > 0) {
        force += PerlinNoise1DRandomNumber() * force * p!.forceJitter;
        spread += PerlinNoise1DRandomNumber() * spread * p!.forceJitter;
      }
      if (p!.colorJitter && p!.colorJitter > 0) {
        colorMul += PerlinNoise1DRandomNumber() * p!.colorJitter * 0.15;
        colorMul = Math.max(0, colorMul);
      }
    }
    this.fluid.splat(x - spread, y, -force * 0.6, force, {
      r: rgb.r * colorMul,
      g: rgb.g * colorMul,
      b: rgb.b * colorMul,
    });
    this.fluid.splat(x + spread, y, force * 0.6, force, {
      r: rgb.r * colorMul,
      g: rgb.g * colorMul,
      b: rgb.b * colorMul,
    });
  }
  private continuousSplat(): void {
    if (!this.fluid) return;
    const pCfg = this.settings?.particles ?? null;
    const bCfg = this.settings?.background ?? null;
    if (bCfg?.fluidEnabled) {
      const { keyboardRenderer } = this.deps;
      const { width, height, keyboardHeight } = this.deps.getLayout();
      const sP = bCfg.fluidParams.sustainedSplatPerturbation;
      const sHas = hasPerturbation(sP);
      for (const midi of keyboardRenderer.getActiveNotes()) {
        let x = keyboardRenderer.midiToX(midi) / Math.max(1, width);
        let y = keyboardHeight / Math.max(1, height);
        const hue = bCfg.fluidParams.splatColorHue;
        let rgb: { r: number; g: number; b: number };
        if (hue !== undefined && hue > 0) {
          rgb = hslToRgbNorm(hue, 0.8, 0.4);
        } else {
          const colorHex = noteToColor(
            midi,
            pCfg?.colorScheme ?? "pitch",
            undefined,
            pCfg?.customColors,
          );
          rgb = hexToRgbNorm(colorHex);
        }
        let dx = 0;
        let dy = 60;
        let colorMul = 0.4;
        if (sHas) {
          if (sP!.positionJitter && sP!.positionJitter > 0) {
            x += PerlinNoise1DRandomNumber() * sP!.positionJitter * 0.02;
            y += PerlinNoise1DRandomNumber() * sP!.positionJitter * 0.02;
          }
          if (sP!.forceJitter && sP!.forceJitter > 0) {
            dx += PerlinNoise1DRandomNumber() * dy * sP!.forceJitter;
            dy += PerlinNoise1DRandomNumber() * dy * sP!.forceJitter;
          }
          if (sP!.colorJitter && sP!.colorJitter > 0) {
            colorMul += PerlinNoise1DRandomNumber() * sP!.colorJitter * 0.15;
            colorMul = Math.max(0, colorMul);
          }
        }
        this.fluid.splat(x, y, dx, dy, {
          r: rgb.r * colorMul,
          g: rgb.g * colorMul,
          b: rgb.b * colorMul,
        });
      }
    }
    if (bCfg?.fluidParams.blockCoverage) {
      const { keyboardRenderer, noteBlockSystem } = this.deps;
      const { height } = this.deps.getLayout();
      const bP = bCfg.fluidParams.blockCoveragePerturbation;
      const bHas = hasPerturbation(bP);
      const blockPositions = noteBlockSystem.getActiveBlockPositions(
        keyboardRenderer,
        height,
      );
      for (const pos of blockPositions) {
        let px = pos.normX;
        let py = pos.normY;
        const hue = bCfg.fluidParams.splatColorHue;
        let rgb: { r: number; g: number; b: number };
        if (hue !== undefined && hue > 0) {
          rgb = hslToRgbNorm(hue, 0.8, 0.5);
        } else {
          const colorHex = noteToColor(
            pos.midi,
            pCfg?.colorScheme ?? "pitch",
            undefined,
            pCfg?.customColors,
          );
          rgb = hexToRgbNorm(colorHex);
        }
        let dx = 0;
        let dy = -20;
        let colorMul = 0.3;
        if (bHas) {
          if (bP!.positionJitter && bP!.positionJitter > 0) {
            px += PerlinNoise1DRandomNumber() * bP!.positionJitter * 0.02;
            py += PerlinNoise1DRandomNumber() * bP!.positionJitter * 0.02;
          }
          if (bP!.forceJitter && bP!.forceJitter > 0) {
            dx += PerlinNoise1DRandomNumber() * Math.abs(dy) * bP!.forceJitter;
            dy += PerlinNoise1DRandomNumber() * Math.abs(dy) * bP!.forceJitter;
          }
          if (bP!.colorJitter && bP!.colorJitter > 0) {
            colorMul += PerlinNoise1DRandomNumber() * bP!.colorJitter * 0.15;
            colorMul = Math.max(0, colorMul);
          }
        }
        this.fluid.splat(px, py, dx, dy, {
          r: rgb.r * colorMul,
          g: rgb.g * colorMul,
          b: rgb.b * colorMul,
        });
      }
    }
  }
}
