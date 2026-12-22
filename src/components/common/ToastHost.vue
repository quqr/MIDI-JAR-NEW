<template>
  <Teleport to="body">
    <div
      class="fixed bottom-4 right-4 z-[1000] flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="alert shadow-lg pointer-events-auto text-sm py-2 px-3 items-start"
        :class="alertClass(toast.type)"
        :role="
          toast.type === 'error' || toast.type === 'warning'
            ? 'alert'
            : 'status'
        "
      >
        <span class="flex-1 break-words">{{ toast.message }}</span>
        <button
          type="button"
          class="btn btn-ghost btn-xs btn-circle"
          :aria-label="t('common.close')"
          @click="dismissToast(toast.id)"
        >
          <Icon name="x" :size="14" aria-hidden="true" />
        </button>
      </div>
    </div>
  </Teleport>
</template>
<script setup lang="ts">
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import { useToast, type ToastType } from "@/composables/useToast";
const { t } = useI18n();
const { toasts, dismissToast } = useToast();
function alertClass(type: ToastType): string {
  switch (type) {
    case "success":
      return "alert-success";
    case "warning":
      return "alert-warning";
    case "error":
      return "alert-error";
    default:
      return "alert-info";
  }
}
</script>
