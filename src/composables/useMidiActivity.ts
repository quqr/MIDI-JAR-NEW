import { ref, onUnmounted } from "vue";
import { createTimerGroup } from "@/shared/timers";
export function useMidiActivity(_deviceName: string) {
  const isActive = ref(false);
  const timers = createTimerGroup();
  const triggerActivity = () => {
    isActive.value = true;
    timers.clearAll();
    timers.set(() => {
      isActive.value = false;
    }, 300);
  };
  onUnmounted(timers.clearAll);
  return { isActive, triggerActivity };
}
export default useMidiActivity;
