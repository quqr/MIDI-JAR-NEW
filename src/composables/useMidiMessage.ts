import { onMounted, onUnmounted } from "vue";
import { useMidiMessagesStore } from "@/stores/midiMessages";
export function useMidiMessage(
  onMessage?: (message: number[], timestamp: number, device: string) => void,
  namespace: string = "debugger",
) {
  const handler = (message: number[], timestamp: number, device: string) => {
    onMessage?.(message, timestamp, device);
  };
  onMounted(async () => {
    if (!onMessage) return;
    const store = useMidiMessagesStore();
    await store.subscribeToNamespace(namespace, handler);
  });
  onUnmounted(() => {
    const store = useMidiMessagesStore();
    store.unsubscribeFromNamespace(namespace, handler);
  });
}
export default useMidiMessage;
