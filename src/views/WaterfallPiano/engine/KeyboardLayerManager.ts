import { Container, Graphics, Sprite, RenderTexture } from "pixi.js";
import type { Renderer } from "pixi.js";
import { createLogger } from "@/utils/logger";
const logger = createLogger("KeyboardLayerManager");
type LayerType = "white" | "black";
export class KeyboardLayerManager {
  private renderer: Renderer | null = null;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private _whiteKeySprite: Sprite | null = null;
  private _whiteKeyRT: RenderTexture | null = null;
  private _blackKeySprite: Sprite | null = null;
  private _blackKeyRT: RenderTexture | null = null;
  private _whiteHighlightContainer: Container | null = null;
  private _whiteHighlightG: Graphics | null = null;
  private _blackHighlightContainer: Container | null = null;
  private _blackHighlightG: Graphics | null = null;
  setup(container: Container, renderer: Renderer): void {
    this.renderer = renderer;
    if (!this._whiteKeySprite) {
      this._whiteKeySprite = new Sprite();
      this._whiteKeySprite.label = "white-keys-static";
      container.addChild(this._whiteKeySprite);
    }
    if (!this._whiteHighlightContainer) {
      this._whiteHighlightContainer = new Container();
      this._whiteHighlightContainer.label = "white-keys-highlight";
      this._whiteHighlightG = new Graphics();
      this._whiteHighlightG.label = "white-keys-highlight-gfx";
      this._whiteHighlightContainer.addChild(this._whiteHighlightG);
      container.addChild(this._whiteHighlightContainer);
    }
    if (!this._blackKeySprite) {
      this._blackKeySprite = new Sprite();
      this._blackKeySprite.label = "black-keys-static";
      container.addChild(this._blackKeySprite);
    }
    if (!this._blackHighlightContainer) {
      this._blackHighlightContainer = new Container();
      this._blackHighlightContainer.label = "black-keys-highlight";
      this._blackHighlightG = new Graphics();
      this._blackHighlightG.label = "black-keys-highlight-gfx";
      this._blackHighlightContainer.addChild(this._blackHighlightG);
      container.addChild(this._blackHighlightContainer);
    }
  }
  resize(width: number, height: number, dpr: number): void {
    this.width = width;
    this.height = height;
    this.dpr = Math.max(1, dpr);
    logger.debug(`[DEBUG-kbbug] resize w=${width} h=${height} dpr=${this.dpr}`);
  }
  rebuildStaticLayer(
    type: LayerType,
    draw: (container: Container) => void,
  ): void {
    if (!this.renderer) {
      logger.warn(
        `[DEBUG-kbbug] rebuildStaticLayer(${type}) ABORT: no renderer`,
      );
      return;
    }
    const rtW = Math.max(1, Math.ceil(this.width));
    const rtH = Math.max(1, Math.ceil(this.height));
    logger.debug(
      `[DEBUG-kbbug] rebuildStaticLayer(${type}) start rtW=${rtW} rtH=${rtH} dpr=${this.dpr}`,
    );
    const rt = RenderTexture.create({
      width: rtW,
      height: rtH,
      resolution: this.dpr,
    });
    const tmpContainer = new Container();
    draw(tmpContainer);
    this.renderer.render({ container: tmpContainer, target: rt });
    tmpContainer.destroy({ children: true });
    const oldRt = type === "white" ? this._whiteKeyRT : this._blackKeyRT;
    const sprite =
      type === "white" ? this._whiteKeySprite : this._blackKeySprite;
    if (type === "white") {
      this._whiteKeyRT = rt;
    } else {
      this._blackKeyRT = rt;
    }
    if (sprite) {
      sprite.texture = rt;
      logger.debug(
        `[DEBUG-kbbug] rebuildStaticLayer(${type}) OK sprite.texture updated, oldRt=${oldRt ? "destroy" : "none"}`,
      );
    } else {
      logger.warn(
        `[DEBUG-kbbug] rebuildStaticLayer(${type}) sprite NULL — texture not assigned!`,
      );
    }
    if (oldRt) oldRt.destroy(true);
  }
  getHighlightGraphics(type: LayerType): Graphics | null {
    return type === "white" ? this._whiteHighlightG : this._blackHighlightG;
  }
  addHighlightText(type: LayerType, text: Container): void {
    const container =
      type === "white"
        ? this._whiteHighlightContainer
        : this._blackHighlightContainer;
    container?.addChild(text);
  }
  clearHighlight(type: LayerType): void {
    const g = type === "white" ? this._whiteHighlightG : this._blackHighlightG;
    const container =
      type === "white"
        ? this._whiteHighlightContainer
        : this._blackHighlightContainer;
    if (!g || !container) return;
    g.clear();
    for (let i = container.children.length - 1; i >= 0; i--) {
      const child = container.children[i];
      if (child === g) continue;
      container.removeChildAt(i);
      try {
        child.destroy();
      } catch (e) {
        logger.warn(
          `[DEBUG-kbbug] Text.destroy() failed (PixiJS TexturePool bug): ${e}`,
        );
      }
    }
  }
  clearAllHighlights(): void {
    this.clearHighlight("white");
    this.clearHighlight("black");
  }
  setVisible(visible: boolean): void {
    if (this._whiteKeySprite) this._whiteKeySprite.visible = visible;
    if (this._blackKeySprite) this._blackKeySprite.visible = visible;
  }
  getDebugSpriteState(): string {
    const w = this._whiteKeySprite;
    const b = this._blackKeySprite;
    const wh = this._whiteHighlightContainer;
    const bh = this._blackHighlightContainer;
    const wT = w?.texture;
    const bT = b?.texture;
    return `whiteSprite(vis=${w?.visible ?? "null"} alpha=${w?.alpha ?? "?"} tex=${wT ? `${wT.width}x${wT.height}` : "null"}) blackSprite(vis=${b?.visible ?? "null"} tex=${bT ? `${bT.width}x${bT.height}` : "null"}) whiteHL(children=${wh?.children.length ?? "?"}) blackHL(children=${bh?.children.length ?? "?"})`;
  }
  dispose(): void {
    this.clearAllHighlights();
    const textures = [this._whiteKeyRT, this._blackKeyRT];
    for (const rt of textures) {
      rt?.destroy(true);
    }
    const displayObjects = [
      this._whiteKeySprite,
      this._whiteHighlightContainer,
      this._blackKeySprite,
      this._blackHighlightContainer,
    ];
    for (const obj of displayObjects) {
      try {
        obj?.destroy({ children: true });
      } catch (e) {
        logger.warn(
          `[DEBUG-kbbug] destroy failed (PixiJS TexturePool bug): ${e}`,
        );
      }
    }
    this._whiteKeyRT = null;
    this._blackKeyRT = null;
    this._whiteKeySprite = null;
    this._whiteHighlightContainer = null;
    this._whiteHighlightG = null;
    this._blackKeySprite = null;
    this._blackHighlightContainer = null;
    this._blackHighlightG = null;
    this.renderer = null;
  }
}
