import { onMounted, onUnmounted } from "vue";
import { createLogger } from "@/utils/logger";
const logger = createLogger("VisibilityRefresh");
export interface VisibilityRefreshTarget {
  forceRedraw: () => void;
}
export function useVisibilityRefresh(target: VisibilityRefreshTarget) {
  let tauriUnlisten: (() => void) | null = null;
  let disposed = false;
  function onVisibilityChange(): void {
    if (!document.hidden) {
      logger.debug("Page became visible, forcing redraw");
      target.forceRedraw();
    }
  }
  async function setupTauriFocusListener(): Promise<void> {
    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        const unlisten = await appWindow.onFocusChanged(
          ({ payload: focused }) => {
            if (focused && !document.hidden) {
              logger.debug("Tauri window focused, forcing redraw");
              target.forceRedraw();
            }
          },
        );
        if (disposed) {
          unlisten();
          return;
        }
        tauriUnlisten = unlisten;
      } catch (e) {
        logger.warn({ err: e }, "Failed to setup Tauri focus listener");
      }
    }
  }
  onMounted(() => {
    document.addEventListener("visibilitychange", onVisibilityChange);
    setupTauriFocusListener();
  });
  onUnmounted(() => {
    disposed = true;
    document.removeEventListener("visibilitychange", onVisibilityChange);
    tauriUnlisten?.();
    tauriUnlisten = null;
  });
}
