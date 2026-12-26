<template>
  <ThemePicker />
</template>
<script setup lang="ts">
import ThemePicker from "@/components/ThemePicker.vue";

// 控件注册表契约：渲染器会传入 modelValue / field / disabled，主题选择器
// 自己通过 theme store 即时生效，无需响应 update:modelValue。
defineProps<{
  modelValue?: unknown;
  field?: unknown;
  disabled?: boolean;
}>();
</script>
