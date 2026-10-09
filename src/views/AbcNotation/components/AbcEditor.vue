<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { Icon } from "@/components/Icon";
import { MAX_ABC_LENGTH } from "../constants";

const { t } = useI18n();

const props = defineProps<{
  modelValue: string;
  warnings: string[];
  tuneCount: number;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  open: [];
  save: [];
  reset: [];
}>();

const charCount = computed(() => props.modelValue.length);
const overLimit = computed(() => charCount.value > MAX_ABC_LENGTH);
// abcjs 的 parseOnly / getMidiFile 只处理第一首 tune，多曲文件需明确告知
const multiTune = computed(() => props.tuneCount > 1);

function onInput(event: Event): void {
  emit("update:modelValue", (event.target as HTMLTextAreaElement).value);
}
</script>

<template>
  <section class="flex flex-col min-h-0 flex-1 min-w-0 gap-2">
    <div class="flex items-center gap-2">
      <div class="min-w-0 flex-1 text-xs font-semibold opacity-60 truncate">
        {{ t("abcNotation.editor.label") }}
      </div>
      <span class="text-xs opacity-50 tabular-nums">{{ charCount }}</span>
    </div>

    <textarea
      :value="modelValue"
      class="textarea textarea-bordered flex-1 min-h-0 w-full resize-none font-mono text-xs leading-relaxed"
      :class="overLimit ? 'textarea-warning' : ''"
      :placeholder="t('abcNotation.editor.placeholder')"
      spellcheck="false"
      :aria-label="t('abcNotation.editor.label')"
      @input="onInput"
    />

    <div class="flex flex-wrap items-center gap-2">
      <button class="btn btn-xs btn-outline" @click="emit('open')">
        {{ t("abcNotation.editor.open") }}
      </button>
      <button class="btn btn-xs btn-outline" @click="emit('save')">
        {{ t("abcNotation.editor.save") }}
      </button>
      <button class="btn btn-xs btn-ghost" @click="emit('reset')">
        {{ t("abcNotation.editor.reset") }}
      </button>
      <span
        v-if="multiTune"
        class="inline-flex items-center gap-1 text-xs text-warning"
      >
        <Icon name="alert-circle" :size="12" />
        {{ t("abcNotation.editor.multiTune", { count: tuneCount }) }}
      </span>
    </div>

    <div v-if="overLimit" class="alert alert-warning py-2 text-xs">
      {{ t("abcNotation.errors.tooLong", { max: MAX_ABC_LENGTH }) }}
    </div>

    <!-- 解析警告：abcjs 不抛异常，语法错误全落这里（已剥 HTML，禁止 v-html） -->
    <div v-if="warnings.length" class="alert alert-warning items-start py-2">
      <div class="min-w-0 text-xs">
        <div class="font-semibold">
          {{ t("abcNotation.warnings.title", { count: warnings.length }) }}
        </div>
        <ul class="mt-0.5 space-y-0.5 opacity-80">
          <li v-for="(w, i) in warnings" :key="i" class="break-words">
            {{ w }}
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>
