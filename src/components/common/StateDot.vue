<template>
  <span
    class="status"
    :class="[statusClass, sizeClass]"
    :role="ariaLabel ? 'img' : undefined"
    :aria-label="ariaLabel || undefined"
  ></span>
</template>
<script setup lang="ts">
import { computed } from "vue";
type StatusType = "success" | "warning" | "error" | "info" | "neutral";
type DotSize = "xs" | "sm" | "md" | "lg";
const props = withDefaults(
  defineProps<{
    status: StatusType;
    size?: DotSize;
    ariaLabel?: string;
  }>(),
  { size: "md", ariaLabel: "" },
);
const statusClass = computed(() =>
  props.status === "neutral" ? "" : `status-${props.status}`,
);
const sizeClass = computed(() => `status-${props.size}`);
</script>
