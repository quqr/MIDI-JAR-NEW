import { ref } from "vue";
export function useEvent<T extends (...args: any[]) => any>(func: T): T {
  const refFn = ref(func);
  refFn.value = func;
  const stableFn = ((...args: Parameters<T>) => {
    return refFn.value(...args);
  }) as T;
  return stableFn;
}
export default useEvent;
