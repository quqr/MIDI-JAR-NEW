import { Application } from "pixi.js";
import { createLogger } from "@/utils/logger";
const logger = createLogger("PixiAppFactory");
export async function createWaterfallApp(
  container: HTMLElement,
): Promise<Application> {
  const app = new Application();
  await app.init({
    resizeTo: container,
    antialias: true,
    backgroundAlpha: 0,
    preference: "webgl",
    resolution: window.devicePixelRatio,
    autoDensity: true,
    autoStart: false,
  });
  container.appendChild(app.canvas);
  app.canvas.style.position = "absolute";
  app.canvas.style.zIndex = "1";
  (globalThis as Record<string, unknown>).__PIXI_APP__ = app;
  logger.debug("PixiJS Application created");
  return app;
}
export async function createOfflineWaterfallApp(
  width: number,
  height: number,
  dpr = 1,
): Promise<Application> {
  const app = new Application();
  await app.init({
    width,
    height,
    antialias: true,
    backgroundAlpha: 0,
    preference: "webgl",
    resolution: dpr,
    autoDensity: false,
    autoStart: false,
  });
  logger.debug(`Offline PixiJS Application created (${width}x${height})`);
  return app;
}
