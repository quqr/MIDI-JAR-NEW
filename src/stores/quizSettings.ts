import { defineStore } from "pinia";
import { ref, watch } from "vue";
import type { QuizSettings } from "@/types";
import {
  createDefaultQuizSettings,
  quizSettingsPersisted,
} from "@/utils/chordQuiz/settings";

/**
 * 和弦练习设置的共享 store。
 *
 * 原先 `useChordQuiz()` 每次调用都各自加载一份 settings 局部 ref；
 * 统一设置服务需要能重置/读取练习设置并让已挂载页面即时生效，因此抽为 Pinia store。
 * 持久化键与信封迁移逻辑仍由 `quizSettingsPersisted` 负责，行为不变。
 */
export const useQuizSettingsStore = defineStore("quizSettings", () => {
  const settings = ref<QuizSettings>(quizSettingsPersisted.load().value);
  watch(
    settings,
    (value) => {
      quizSettingsPersisted.save(value);
    },
    { deep: true },
  );
  function replace(next: QuizSettings): void {
    settings.value = next;
  }
  function update(patch: Partial<QuizSettings>): void {
    settings.value = { ...settings.value, ...patch };
  }
  function reset(): void {
    settings.value = createDefaultQuizSettings();
  }
  return { settings, replace, update, reset };
});
