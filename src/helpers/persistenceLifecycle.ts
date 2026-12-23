import { flushAllPersisted } from "@/helpers/persist";
import { getTauriAPI, isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";

const logger = createLogger("PersistenceFlush");

/** Tauri 退出前由 Rust 侧发出（见 src-tauri/src/lib.rs 的 RunEvent::ExitRequested） */
export const TAURI_BEFORE_QUIT_EVENT = "app:on-before-quit";

type FlushReason = "visibilitychange" | "pagehide" | "beforeunload" | "tauri";

function runFlush(reason: FlushReason): void {
  try {
    flushAllPersisted();
  } catch (e) {
    logger.warn(`统一 flush（${reason}）失败: ${String(e)}`);
  }
}

/**
 * 安装统一 flush 事件（REL-01）。
 *
 * - `visibilitychange: hidden` 与 `pagehide`：移动端/切后台/刷新时最可靠的落盘时机；
 * - `beforeunload`：仅作同步兜底（localStorage.setItem 是同步的，flush 不依赖异步回调）；
 * - Tauri：监听 `app:on-before-quit`，在原生退出流程里落盘。
 *
 * 返回卸载函数（测试与热更新用）。
 */
export function installPersistenceFlush(): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const onVisibilityChange = (): void => {
    if (document.visibilityState === "hidden") runFlush("visibilitychange");
  };
  const onPageHide = (): void => runFlush("pagehide");
  const onBeforeUnload = (): void => runFlush("beforeunload");
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", onPageHide);
  window.addEventListener("beforeunload", onBeforeUnload);

  if (isTauri()) {
    try {
      getTauriAPI().on(TAURI_BEFORE_QUIT_EVENT, () => runFlush("tauri"));
    } catch (e) {
      logger.warn(`无法监听 ${TAURI_BEFORE_QUIT_EVENT}: ${String(e)}`);
    }
  }

  return () => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", onPageHide);
    window.removeEventListener("beforeunload", onBeforeUnload);
  };
}
