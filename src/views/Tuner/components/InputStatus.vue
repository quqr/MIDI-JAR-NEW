<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import { animate } from "animejs";
import type { TunerStatus } from "../types";
const props = defineProps<{
  status: TunerStatus;
  errorKey: string;
}>();
const emit = defineEmits<{
  (e: "retry"): void;
}>();
const { t } = useI18n();
const prefersReducedMotion =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const statusDot = ref<HTMLElement>();
let fadeAnim: ReturnType<typeof animate> | null = null;
const statusClass = computed(
  (): string =>
    ({
      idle: "status-neutral",
      starting: "status-warning",
      listening: "status-success",
      error: "status-error",
    })[props.status],
);
const statusText = computed(() => t(`tuner.status.${props.status}`));
const errorText = computed(() => (props.errorKey ? t(props.errorKey) : ""));
watch(
  () => props.status,
  () => {
    if (!statusDot.value) return;
    fadeAnim?.cancel();
    fadeAnim = animate(statusDot.value, {
      opacity: [0, 1],
      duration: prefersReducedMotion ? 0 : 200,
      ease: "outQuad",
    });
  },
);
onMounted(() => {
  if (!statusDot.value) return;
  fadeAnim = animate(statusDot.value, {
    opacity: [0, 1],
    duration: prefersReducedMotion ? 0 : 200,
    ease: "outQuad",
  });
});
onUnmounted(() => {
  fadeAnim?.revert();
  fadeAnim = null;
});
</script>
<template>
  <div class="flex flex-wrap items-center gap-2">
    <span ref="statusDot" class="status" :class="statusClass" />
    <span class="text-xs text-base-content/60">{{ statusText }}</span>
    <template v-if="status === 'error'">
      <span v-if="errorText" class="text-xs text-error">{{ errorText }}</span>
      <button type="button" class="btn btn-ghost btn-xs" @click="emit('retry')">
        {{ t("tuner.status.retry") }}
      </button>
    </template>
  </div>
</template>
