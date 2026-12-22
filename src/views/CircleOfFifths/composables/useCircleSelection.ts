import { computed, ref, watch } from "vue";
import { useSettingsStore } from "@/stores";
import {
  buildRelations,
  findPosition,
  type CircleKey,
  type KeyMode,
  type KeySelection,
} from "../circleOfFifths";
import { useCircleAudio } from "../useCircleAudio";
/**
 * 五度圈页面级选择状态：当前选中调性、图钉移调源、播放中高亮。
 * 调性持久化由全局 settingsStore.notation.key 负责，本组合式函数不额外持久化。
 */
export function useCircleSelection(
  circle: CircleKey[],
  audio: ReturnType<typeof useCircleAudio>,
) {
  const settingsStore = useSettingsStore();
  const currentKey = computed<KeySelection>(() => ({
    position: findPosition(
      circle,
      settingsStore.settings.notation.key,
      "major",
    ),
    mode: "major",
  }));
  const selected = ref<KeySelection>({
    position: currentKey.value.position,
    mode: "major",
  });
  const slot = computed(() => circle[selected.value.position] ?? circle[0]);
  const selectedTonic = computed(() =>
    selected.value.mode === "major"
      ? slot.value.majorTonic
      : slot.value.minorTonic,
  );
  const relations = computed(() => buildRelations(circle, selected.value));
  let selfTriggered = false;
  watch(
    () => settingsStore.settings.notation.key,
    (tonic) => {
      if (selfTriggered) {
        selfTriggered = false;
        return;
      }
      selected.value = {
        position: findPosition(circle, tonic, "major"),
        mode: "major",
      };
    },
  );
  function useAsCurrent(): void {
    selfTriggered = true;
    void settingsStore.updateSetting("notation.key", slot.value.majorTonic);
  }
  function selectPosition(position: number, mode: KeyMode): void {
    selected.value = { position, mode };
  }
  const playingKey = computed(() => {
    const playing = audio.playing.value;
    if (!playing) return null;
    if (playing.kind === "chord") {
      return { tonic: selectedTonic.value, mode: selected.value.mode };
    }
    return { tonic: playing.tonic, mode: playing.mode };
  });
  const sourceTonic = ref<string | null>(null);
  const sourceMode = ref<KeyMode | null>(null);
  function pinSource(): void {
    sourceTonic.value = selectedTonic.value;
    sourceMode.value = selected.value.mode;
  }
  function clearSource(): void {
    sourceTonic.value = null;
    sourceMode.value = null;
  }
  return {
    currentKey,
    selected,
    selectedTonic,
    relations,
    selectPosition,
    useAsCurrent,
    playingKey,
    sourceTonic,
    sourceMode,
    pinSource,
    clearSource,
  };
}
