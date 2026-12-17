/**
 * VexFlow 按需加载器。
 *
 * VexFlow 打包后约 1MB，而 Notation 是跨页面共享组件（和弦 / 音阶 / 乐谱等）。
 * 若静态引入，任何 import Notation 的页面都会把整个引擎拖进依赖图，
 * 路由级懒加载形同失效。因此改为：首次渲染前 `await loadVexFlow()`，
 * 之后的同步渲染路径统一走 `getVexFlow()` 读缓存。
 */
export type VexFlowModule = typeof import("vexflow/bravura");

let loaded: VexFlowModule | null = null;
let pending: Promise<VexFlowModule> | null = null;

export function loadVexFlow(): Promise<VexFlowModule> {
  if (loaded) return Promise.resolve(loaded);
  if (!pending) {
    pending = import("vexflow/bravura")
      .then((mod) => {
        loaded = mod;
        pending = null;
        return mod;
      })
      .catch((err: unknown) => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export function isVexFlowLoaded(): boolean {
  return loaded !== null;
}

/** 同步取已加载的 VexFlow。未加载时抛错，用于暴露「忘了 await」的编程错误。 */
export function getVexFlow(): VexFlowModule {
  if (!loaded) {
    throw new Error("VexFlow 尚未加载，请先 await loadVexFlow()");
  }
  return loaded;
}
