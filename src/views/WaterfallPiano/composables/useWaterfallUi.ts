import { ref, computed, onMounted } from "vue";
import type { PlayerState } from "../state/PlayerStateMachine";
import type { PlayerStateMachine } from "../state/PlayerStateMachine";
export type WaterfallPanelTab = "library" | "settings";

/** 沉浸模式快捷键：Alt+I；不再占用 Tab，避免破坏键盘焦点遍历。 */
export function isImmersiveShortcut(
  e: Pick<KeyboardEvent, "altKey" | "ctrlKey" | "metaKey" | "code" | "key">,
): boolean {
  return (
    e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    (e.code === "KeyI" || e.key.toLowerCase() === "i")
  );
}
export function useWaterfallUi(stateMachine: PlayerStateMachine) {
  const playerState = ref<PlayerState>(stateMachine.getState());
  const panelOpen = ref(false);
  const panelTab = ref<WaterfallPanelTab>("library");
  const uiHidden = ref(false);
  const errorMessage = ref("");
  function togglePanel(): void {
    panelOpen.value = !panelOpen.value;
  }
  const isPlaying = computed(() => playerState.value === "playing");
  const isPaused = computed(() => playerState.value === "paused");
  const isError = computed(() => playerState.value === "error");
  function onRetry(): void {
    errorMessage.value = "";
    stateMachine.setState("idle");
  }
  onMounted(() => {
    stateMachine.onStateChange((newState) => {
      playerState.value = newState;
    });
  });
  return {
    playerState,
    panelOpen,
    panelTab,
    uiHidden,
    errorMessage,
    isPlaying,
    isPaused,
    isError,
    togglePanel,
    onRetry,
  };
}
