<script setup lang="ts">
import { useI18n } from "vue-i18n";

/** 导入/导出结果提示条；导入被丢弃的字段可展开查看明细。 */
defineProps<{
  notice: string;
  warnings: { code: string; path: string }[];
}>();

const emit = defineEmits<{ dismiss: [] }>();
const { t } = useI18n();
</script>

<template>
  <div
    v-if="notice"
    class="flex flex-wrap items-center gap-2 bg-info/15 px-3 py-1 text-xs"
  >
    <span>{{ notice }}</span>
    <details v-if="warnings.length > 0" class="min-w-0">
      <summary class="cursor-pointer opacity-70">
        {{ t("satb.import.warningDetail") }}
      </summary>
      <ul class="mt-1 max-h-32 overflow-auto font-mono text-[11px]">
        <li v-for="(warning, index) in warnings" :key="index">
          <span class="opacity-60">{{ warning.code }}</span>
          <span class="ml-2 opacity-80">{{ warning.path }}</span>
        </li>
      </ul>
    </details>
    <button class="btn btn-ghost btn-xs ml-auto" @click="emit('dismiss')">
      ×
    </button>
  </div>
</template>
