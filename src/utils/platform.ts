import { ref } from "vue";
import { getTauriAPI, isTauri } from "./tauri";

/**
 * 平台检测助手。
 *
 * 移动端判定有两级：
 * 1. 同步初判：按 UA 关键词（覆盖 Web 浏览器与 iPadOS 13+ 伪装成 Mac 的情况）。
 * 2. Tauri 校准：`get_platform` 命令返回 android / ios / windows / darwin / linux，
 *    在 main.ts 启动时异步修正，避免 Rust 侧与 UA 判断不一致。
 *
 * 消费方应始终读 `isMobilePlatform()`（响应式），不要自己再写 UA 正则。
 */
const isMobile = ref(guessMobileFromUserAgent());

function guessMobileFromUserAgent(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const classic =
    /Android|iPhone|iPod|Mobile|Windows Phone/i.test(ua) ||
    /^iPad/i.test(ua);
  // iPadOS 13+ 桌面模式 UA 与 macOS 相同，靠触点数区分
  const iPadAsMac =
    /Macintosh/i.test(ua) &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1;
  return classic || iPadAsMac;
}

function isMobileOsName(os: string): boolean {
  const name = os.toLowerCase();
  return name === "android" || name === "ios";
}

/** 启动时调用一次；Web 环境下只保留 UA 判断结果。 */
export async function initPlatformDetection(): Promise<void> {
  if (!isTauri()) return;
  try {
    const os = await getTauriAPI().app.getPlatform();
    isMobile.value = isMobileOsName(os);
  } catch {
    // 命令不可用时维持 UA 初判
  }
}

/** 响应式的移动端标记（ref，模板与 computed 中直接用）。 */
export function isMobilePlatform(): boolean {
  return isMobile.value;
}

export { isMobile };
