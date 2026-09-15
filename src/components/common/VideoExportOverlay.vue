<template>
  
  <dialog v-if="open" class="modal modal-open" aria-modal="true">
    <div class="modal-box max-w-sm text-center">
      <span
        class="loading loading-spinner loading-lg text-primary mb-3"
        aria-hidden="true"
      ></span>
      <h3 class="text-lg font-bold text-base-content">
        {{ t("videoExport.exportingTitle") }}
      </h3>
      <p class="mt-1 text-sm text-base-content/60">
        {{ t("videoExport.exportingBlocked") }}
      </p>
      <progress
        class="progress progress-primary w-full mt-4"
        :value="Math.round(progress * 100)"
        max="100"
      ></progress>
      <p class="mt-2 text-sm tabular-nums text-base-content/70">
        {{ t("videoExport.progress") }} {{ Math.round(progress * 100) }}%
        <template
          v-if="realtimeFactor !== null && realtimeFactor !== undefined"
        >
          · ×{{ realtimeFactor.toFixed(1) }} {{ t("videoExport.realtime") }}
        </template>
      </p>
      <div class="modal-action justify-center">
        <button class="btn btn-warning btn-sm" @click="$emit('cancel')">
          {{ t("videoExport.cancel") }}
        </button>
      </div>
    </div>
    
    <div class="modal-backdrop bg-black/60"></div>
  </dialog>
</template>
<script setup lang="ts">
import { useI18n } from "vue-i18n";
const { t } = useI18n();
defineProps<{
  open: boolean;
  progress: number;
  realtimeFactor?: number | null;
}>();
defineEmits<{ cancel: [] }>();
</script>
