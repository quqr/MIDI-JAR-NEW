<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { RENDER_DEBOUNCE_MS } from "../constants";
import { readCssVar } from "@/helpers/color";
import { renderAbcTune } from "../abcjsAdapter";

const { t } = useI18n();

const props = defineProps<{ source: string }>();

/** abcjs 渲染目标。必须是 HTMLElement——renderAbc 传字符串时按 element ID 解析，
 *  传 CSS 选择器会静默失败且不报错。 */
const target = ref<HTMLElement | null>(null);
let debounceTimer: ReturnType<typeof setTimeout> | null = null;
const failed = ref(false);

const isEmpty = computed(() => props.source.trim().length === 0);

// abcjs 不会跟随 daisyUI 主题，须读实际生效的 CSS 变量
const foreground = computed(() =>
  readCssVar("--color-base-content", "#000000"),
);

function render(): void {
  if (!target.value) return;
  if (isEmpty.value) {
    target.value.replaceChildren();
    failed.value = false;
    return;
  }
  const tune = renderAbcTune(target.value, props.source, foreground.value);
  // 语法错误不抛异常，仍会渲染出 tune，故这里只判「完全渲染不出来」
  failed.value = tune === null;
}

function scheduleRender(): void {
  if (debounceTimer != null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    render();
  }, RENDER_DEBOUNCE_MS);
}

watch(() => props.source, scheduleRender);
watch(foreground, scheduleRender);

onMounted(render);
</script>

<template>
  <div
    class="card card-border bg-base-100 h-full min-h-0 flex flex-col"
  >
    <div class="card-body p-3 sm:p-4 flex-1 min-h-0 flex flex-col">
      <div class="mb-2 text-xs font-semibold opacity-60">
        {{ t("abcNotation.preview.title") }}
      </div>
      <div v-if="isEmpty" class="py-8 text-center text-base-content/50">
        {{ t("abcNotation.preview.empty") }}
      </div>
      <div v-else-if="failed" class="alert alert-warning">
        {{ t("abcNotation.preview.renderFailed") }}
      </div>
      <div
        v-show="!failed"
        ref="target"
        class="min-h-32 flex-1 overflow-auto"
      />
    </div>
  </div>
</template>
