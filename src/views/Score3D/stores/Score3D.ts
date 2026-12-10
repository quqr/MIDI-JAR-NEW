import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { createPersisted } from "@/helpers/persist";
import { isObject } from "@/helpers/object";
import { DEFAULT_BACKGROUND, SCORE3D_STORAGE_KEY } from "../constants";
interface Score3dPersisted {
  backgroundColor: string;
}
function isHexColor(v: unknown): v is string {
  return (
    typeof v === "string" &&
    /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v)
  );
}
const persisted = createPersisted<Score3dPersisted>({
  key: SCORE3D_STORAGE_KEY,
  version: 1,
  defaults: () => ({ backgroundColor: DEFAULT_BACKGROUND }),
  merge: (_defaults, data) => {
    // 历史数据可能被手工改成非法色值，加载时统一兜回默认色
    const raw = isObject(data)
      ? (data as { backgroundColor?: unknown }).backgroundColor
      : data;
    return {
      backgroundColor: isHexColor(raw) ? raw : DEFAULT_BACKGROUND,
    };
  },
});
export const useScore3dStore = defineStore("score3d", () => {
  const backgroundColor = ref<string>(persisted.load().value.backgroundColor);
  watch(backgroundColor, (value) => persisted.save({ backgroundColor: value }));
  function setBackgroundColor(value: string): void {
    backgroundColor.value = value;
  }
  return {
    backgroundColor,
    setBackgroundColor,
  };
});
