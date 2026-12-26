<template>
  <InputNote
    :model-value="(modelValue as string) ?? 'C'"
    learn
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
<script setup lang="ts">
import { InputNote } from "@/components/InputNote";
withDefaults(
  defineProps<{
    modelValue?: unknown;
    disabled?: boolean;
  }>(),
  { modelValue: undefined, disabled: false },
);
const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();
</script>
