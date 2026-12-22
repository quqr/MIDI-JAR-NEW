<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import { Chord } from "tonal";
import { Icon } from "@/components/Icon";
import ChordName from "@/components/ChordName/ChordName.vue";
import { createTimerGroup } from "@/shared/timers";
import {
  keyDisplayName,
  parseProgression,
  transposeProgression,
  type AccidentalPreference,
  type KeyMode,
  type TransposedToken,
} from "../circleOfFifths";
const props = defineProps<{
  sourceTonic: string | null;
  sourceMode: KeyMode | null;
  targetTonic: string;
  targetMode: KeyMode;
  accidentals: AccidentalPreference;
}>();
const emit = defineEmits<{
  (e: "pin-source"): void;
  (e: "clear-source"): void;
}>();
const { t } = useI18n();
const progression = ref("C Am F G");
const tokens = computed<string[]>(() => parseProgression(progression.value));
const result = computed<TransposedToken[] | null>(() => {
  if (!props.sourceTonic) return null;
  if (!tokens.value.length) return null;
  return transposeProgression(
    progression.value,
    props.sourceTonic,
    props.targetTonic,
    props.accidentals,
  );
});
const hasInvalid = computed(
  () => result.value?.some((token) => !token.valid) ?? false,
);
const sourceLabel = computed(() =>
  props.sourceTonic
    ? keyDisplayName(props.sourceTonic, props.sourceMode ?? "major")
    : null,
);
const targetLabel = computed(() =>
  keyDisplayName(props.targetTonic, props.targetMode),
);
const isIdentity = computed(
  () =>
    !!props.sourceTonic &&
    props.sourceTonic === props.targetTonic &&
    props.sourceMode === props.targetMode,
);
const copied = ref(false);
const copiedTimers = createTimerGroup();
async function copyResult(): Promise<void> {
  const text = result.value
    ?.filter((token) => token.valid)
    .map((token) => token.output)
    .join(" ");
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    copied.value = true;
    copiedTimers.clearAll();
    copiedTimers.set(() => {
      copied.value = false;
    }, 1400);
  } catch {
    // 剪贴板不可用时静默忽略
  }
}
function dictionaryTo(symbol: string): string {
  return `/chord-dictionary/${encodeURIComponent(symbol)}`;
}
function isChordSymbol(token: string): boolean {
  const chord = Chord.get(token);
  return !chord.empty && !!chord.tonic;
}
</script>
<template>
  <section class="card bg-base-100 border border-base-300">
    <div class="card-body p-4 gap-3">
      <div class="flex items-center justify-between gap-2">
        <h3
          class="text-xs font-semibold uppercase tracking-wide text-base-content/50"
        >
          {{ t("circleOfFifths.transpose.title") }}
        </h3>
        <button
          v-if="sourceTonic"
          type="button"
          class="btn btn-ghost btn-xs"
          @click="emit('clear-source')"
        >
          <Icon name="reset" :size="12" />
          {{ t("circleOfFifths.transpose.clear") }}
        </button>
      </div>
      <label class="input input-sm w-full">
        <span class="label text-xs text-base-content/50 shrink-0">
          {{ t("circleOfFifths.transpose.inputLabel") }}
        </span>
        <input
          v-model="progression"
          type="text"
          class="grow"
          :placeholder="t('circleOfFifths.transpose.placeholder')"
          spellcheck="false"
          autocomplete="off"
        />
      </label>

      <div class="flex items-center gap-2 flex-wrap">
        <template v-if="sourceLabel">
          <span class="badge badge-sm badge-outline gap-1">
            {{ t("circleOfFifths.transpose.source") }}
            <span class="font-semibold">{{ sourceLabel }}</span>
          </span>
          <Icon name="arrow-right" :size="14" class="text-base-content/40" />
          <span class="badge badge-sm badge-primary gap-1">
            {{ t("circleOfFifths.transpose.target") }}
            <span class="font-semibold">{{ targetLabel }}</span>
          </span>
        </template>
        <button
          v-else
          type="button"
          class="btn btn-sm btn-outline"
          @click="emit('pin-source')"
        >
          <Icon name="pin" :size="14" />
          {{ t("circleOfFifths.transpose.pinSource", { key: targetLabel }) }}
        </button>
      </div>

      <div v-if="result" class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <template
            v-for="(token, index) in result"
            :key="`${token.input}-${index}`"
          >
            <RouterLink
              v-if="token.valid && token.output"
              :to="dictionaryTo(token.output)"
              class="badge badge-sm transition-opacity duration-150 hover:opacity-75"
              :class="isIdentity ? 'badge-ghost' : 'badge-primary badge-soft'"
            >
              <ChordName :chord="token.output" size="sm" />
            </RouterLink>
            <span
              v-else
              class="badge badge-sm badge-error badge-soft tooltip"
              :data-tip="t('circleOfFifths.transpose.invalid')"
            >
              {{ token.input }}
            </span>
          </template>
          <button
            v-if="!isIdentity"
            type="button"
            class="btn btn-ghost btn-xs ml-auto gap-1"
            :class="copied ? 'text-success' : ''"
            @click="copyResult"
          >
            <Icon :name="copied ? 'check' : 'save'" :size="12" />
            {{
              copied
                ? t("circleOfFifths.transpose.copied")
                : t("circleOfFifths.transpose.copy")
            }}
          </button>
        </div>
        <p v-if="hasInvalid" class="text-xs text-error">
          {{ t("circleOfFifths.transpose.invalid") }}
        </p>
        <p
          v-else-if="!isIdentity"
          class="text-xs text-base-content/50 leading-relaxed"
        >
          {{ t("circleOfFifths.transpose.semantics") }}
        </p>
      </div>
      <p
        v-else-if="!sourceTonic"
        class="text-xs text-base-content/50 leading-relaxed"
      >
        {{ t("circleOfFifths.transpose.hint") }}
      </p>
      <ul v-else class="flex flex-wrap gap-1.5">
        <li
          v-for="(token, index) in tokens"
          :key="`${token}-${index}`"
          class="badge badge-sm badge-ghost"
        >
          <ChordName v-if="isChordSymbol(token)" :chord="token" size="sm" />
          <template v-else>{{ token }}</template>
        </li>
      </ul>
      <RouterLink
        v-if="result"
        to="/chord-dictionary"
        class="btn btn-ghost btn-xs self-start"
      >
        <Icon name="book" :size="12" />
        {{ t("circleOfFifths.actions.openInDictionary") }}
      </RouterLink>
    </div>
  </section>
</template>
