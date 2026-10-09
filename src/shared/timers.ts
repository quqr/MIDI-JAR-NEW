/**
 * 可统一取消的定时器组。
 *
 * 收敛项目里反复出现的「模块级变量累积 setTimeout + 手写 clearTimeout」模式
 * （原先分散在 useChordDetail / useMidiActivity / useTapTempo / useAbcPlayer 等处）。
 *
 * 不适合套用本工具的两种既有模式（刻意保留原样）：
 * - token 守卫型（useCircleAudio）：以递增 token 令过期回调自行失效，无 clearTimeout；
 * - flush-0 批处理型（useMidiLatency / useMidiMessages）：以 ref 布尔量去重调度微批刷新。
 */
export interface TimerGroup {
  /** 注册一个定时器；触发后自动移出组。 */
  set(fn: () => void, ms: number): void;
  /** 取消组内全部未触发的定时器。 */
  clearAll(): void;
  /** 组内是否还有未触发的定时器。 */
  readonly size: number;
}

export function createTimerGroup(): TimerGroup {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  return {
    set(fn: () => void, ms: number): void {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    },
    clearAll(): void {
      for (const t of timers) clearTimeout(t);
      timers.clear();
    },
    get size(): number {
      return timers.size;
    },
  };
}
