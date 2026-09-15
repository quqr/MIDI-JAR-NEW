import { Container, Graphics, Sprite, Texture } from "pixi.js";
import type { BackgroundConfig } from "../types";
import { GalaxyRenderer } from "./GalaxyRenderer";
export class BackgroundRenderer {
  private bgGraphics: Graphics | null = null;
  private bgImage: Sprite | null = null;
  private bgTexture: Texture | null = null;
  private imageToken = 0;
  private imageLoadPromise: Promise<void> = Promise.resolve();
  private galaxyRenderer = new GalaxyRenderer();
  private config: BackgroundConfig | null = null;
  private width = 0;
  private height = 0;
  private dirty = true;
  private fluidActive = false;
  init(container: Container, config: BackgroundConfig): void {
    this.bgGraphics = new Graphics();
    container.addChild(this.bgGraphics);
    this.config = config;
    this.dirty = true;
    if (config.backgroundImage) {
      this.applyBackgroundImage(config.backgroundImage);
    }
    this.galaxyRenderer.init(container, config.galaxy);
    this.galaxyRenderer.resize(this.width, this.height);
  }
  resize(width: number, height: number, _dpr: number): void {
    this.width = width;
    this.height = height;
    this.dirty = true;
    this.layoutImage();
    this.galaxyRenderer.resize(width, height, _dpr);
  }
  setBackgroundConfig(config: BackgroundConfig): void {
    const prevImage = this.config?.backgroundImage;
    this.config = config;
    this.dirty = true;
    if ((config.backgroundImage ?? null) !== (prevImage ?? null)) {
      this.applyBackgroundImage(config.backgroundImage ?? null);
    }
    this.galaxyRenderer.setConfig(config.galaxy);
  }
  setFluidActive(active: boolean): void {
    if (this.fluidActive === active) return;
    this.fluidActive = active;
    this.dirty = true;
  }
  render(time: number): void {
    if (this.bgGraphics && this.config && this.dirty) {
      this.bgGraphics.clear();
      this.bgGraphics.rect(0, 0, this.width, this.height);
      if (!this.fluidActive) {
        this.bgGraphics.fill(this.config.solidColor);
      }
      if (this.bgImage) {
        this.bgImage.visible = !this.fluidActive;
        this.layoutImage();
      }
      this.dirty = false;
    }
    this.galaxyRenderer.render(time);
  }
  get imageSettled(): Promise<void> {
    return this.imageLoadPromise;
  }
  dispose(): void {
    this.imageToken++; // 使未完成的图片加载失效
    this.bgImage?.destroy();
    this.bgImage = null;
    this.bgTexture?.destroy(true);
    this.bgTexture = null;
    this.bgGraphics?.destroy();
    this.bgGraphics = null;
    this.galaxyRenderer.dispose();
  }
  private applyBackgroundImage(dataUrl: string | null): void {
    const token = ++this.imageToken;
    this.removeImageSprite();
    if (!dataUrl) {
      this.imageLoadPromise = Promise.resolve();
      this.dirty = true;
      return;
    }
    this.imageLoadPromise = new Promise<void>((resolve) => {
      const img = new Image();
      const settle = () => resolve();
      img.onload = () => {
        const gfx = this.bgGraphics;
        if (token !== this.imageToken || !gfx) {
          settle();
          return;
        }
        const texture = Texture.from(img);
        if (token !== this.imageToken) {
          texture.destroy(true);
          settle();
          return;
        }
        this.bgTexture = texture;
        const sprite = new Sprite(texture);
        const parent = gfx.parent;
        if (parent) {
          parent.addChildAt(sprite, parent.getChildIndex(gfx) + 1);
          this.bgImage = sprite;
          this.layoutImage();
          this.dirty = true;
        } else {
          texture.destroy(true);
        }
        settle();
      };
      img.onerror = () => {
        this.dirty = true;
        settle();
      };
      img.src = dataUrl;
    });
  }
  private removeImageSprite(): void {
    if (this.bgImage) {
      this.bgImage.destroy();
      this.bgImage = null;
    }
    if (this.bgTexture) {
      this.bgTexture.destroy(true);
      this.bgTexture = null;
    }
  }
  private layoutImage(): void {
    if (!this.bgImage || !this.bgTexture) return;
    const tw = this.bgTexture.width;
    const th = this.bgTexture.height;
    if (!tw || !th || !this.width || !this.height) return;
    const scale = Math.max(this.width / tw, this.height / th);
    this.bgImage.scale.set(scale);
    this.bgImage.position.set(
      (this.width - tw * scale) / 2,
      (this.height - th * scale) / 2,
    );
  }
}
