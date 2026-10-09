<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-sm">
        {{ t("WaterfallPiano.backgroundImage") }}
      </span>
      <div class="flex items-center gap-2">
        <button
          v-if="imageUrl"
          class="btn btn-xs btn-ghost"
          @click="clearImage"
        >
          {{ t("WaterfallPiano.bgImageClear") }}
        </button>
        <button class="btn btn-xs btn-neutral" @click="pickImage">
          {{ t("WaterfallPiano.bgImageChoose") }}
        </button>
      </div>
    </div>
    <img
      v-if="imageUrl"
      :src="imageUrl"
      class="w-28 h-16 object-cover rounded border border-base-content/20"
      alt=""
    />
    <p class="text-xs text-base-content/60">
      {{ t("WaterfallPiano.backgroundImageHint") }}
    </p>
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useFilePicker } from "@/composables/useFilePicker";
import { useWaterfallPianoStore } from "../stores/WaterfallPiano";
const { t } = useI18n();
const store = useWaterfallPianoStore();
const { openFile } = useFilePicker();
const imageUrl = computed(
  () => store.settings.background.backgroundImage ?? "",
);
function clearImage(): void {
  store.updateSetting("background", "backgroundImage", undefined);
}
// 统一走 useFilePicker：Tauri 下弹原生对话框，浏览器走标准 file input
async function pickImage(): Promise<void> {
  const picked = await openFile("image/*");
  if (!picked) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const MAX_SIDE = 1920;
      const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
      store.updateSetting("background", "backgroundImage", dataUrl);
    };
    img.src = reader.result as string;
  };
  reader.readAsDataURL(new Blob([picked.data]));
}
</script>
