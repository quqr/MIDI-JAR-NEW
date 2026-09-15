import { ref, shallowRef, onUnmounted } from "vue";
import { createLogger } from "@/utils/logger";
import type { NoteBlockMode } from "../engine/NoteBlockSystem";
import type { WaterfallEngine } from "../engine/WaterfallEngine";
import type { PlayerStateMachine } from "../state/PlayerStateMachine";
import type { PlaybackStrategy } from "../strategies/modeStrategies";
import { useVisibilityRefresh } from "./useVisibilityRefresh";
const logger = createLogger("WaterfallEngine");
export interface UseWaterfallEngineOptions {
  stateMachine: PlayerStateMachine;
  getStrategy: () => PlaybackStrategy | null;
  onEngineInit?: () => void;
}
export function useWaterfallEngine(options: UseWaterfallEngineOptions) {
  const { stateMachine, getStrategy, onEngineInit } = options;
  const engineRef = shallowRef<WaterfallEngine | null>(null);
  const mode = ref<NoteBlockMode>("realtime");
  useVisibilityRefresh({
    forceRedraw: () => engineRef.value?.forceRedraw(),
  });
  function onModeChange(m: NoteBlockMode): void {
    if (!stateMachine.canSwitchMode) {
      logger.warn(`Cannot switch mode in state: ${stateMachine.getState()}`);
      return;
    }
    mode.value = m;
    engineRef.value?.setMode(m);
  }
  function onEngineReady(engine: WaterfallEngine): void {
    engineRef.value = engine;
    engine.frameCallback = () => {
      if (!stateMachine.isPlaying) return;
      getStrategy()?.tick();
    };
    onEngineInit?.();
  }
  onUnmounted(() => {
    engineRef.value?.dispose();
    engineRef.value = null;
  });
  return {
    engineRef,
    mode,
    onModeChange,
    onEngineReady,
  };
}
