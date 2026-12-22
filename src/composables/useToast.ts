import { readonly, ref } from "vue";
export type ToastType = "info" | "success" | "warning" | "error";
export interface ToastItem {
  id: number;
  message: string;
  type: ToastType;
  duration: number;
}
export interface ToastOptions {
  type?: ToastType;
  duration?: number;
}
const DEFAULT_DURATION_MS = 3500;
const MAX_TOASTS = 4;
const items = ref<ToastItem[]>([]);
const timers = new Map<number, ReturnType<typeof setTimeout>>();
let nextId = 1;
export function dismissToast(id: number): void {
  const timer = timers.get(id);
  if (timer) {
    clearTimeout(timer);
    timers.delete(id);
  }
  items.value = items.value.filter((item) => item.id !== id);
}
export function clearToasts(): void {
  for (const timer of timers.values()) clearTimeout(timer);
  timers.clear();
  items.value = [];
}
/** 轻量全局提示：只负责短反馈的排队与自动消失，不做通知中心。 */
export function showToast(message: string, options: ToastOptions = {}): number {
  const duration = options.duration ?? DEFAULT_DURATION_MS;
  const id = nextId++;
  items.value = [
    ...items.value,
    {
      id,
      message,
      type: options.type ?? "info",
      duration,
    },
  ].slice(-MAX_TOASTS);
  if (duration > 0) {
    timers.set(
      id,
      setTimeout(() => dismissToast(id), duration),
    );
  }
  return id;
}
export function useToast() {
  return {
    toasts: readonly(items),
    showToast,
    dismissToast,
    clearToasts,
  };
}
