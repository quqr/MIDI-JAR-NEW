<template>
  <ul class="flex flex-col gap-2">
    <li
      v-for="disabledChord in disabledChords"
      :key="disabledChord"
      class="flex items-center justify-between rounded-lg bg-base-200/50 p-2"
    >
      <span class="text-sm font-mono">{{ disabledChord }}</span>
      <div class="flex gap-1">
        <RouterLink
          :to="`/chord-dictionary/${encodeURIComponent(`C${disabledChord}`)}`"
          class="btn btn-ghost btn-sm btn-square"
        >
          <Icon name="dictionary" size="14" />
        </RouterLink>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square text-error"
          :aria-label="t('common.delete')"
          @click="deleteDisabled(disabledChord)"
        >
          <Icon name="trash" size="14" />
        </button>
      </div>
    </li>
    <li v-if="!disabledChords.length">
      <span class="text-sm text-base-content/70">
        {{ t("settings.chordDictionarySettings.noDisabledChords") }}
      </span>
    </li>
  </ul>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink } from "vue-router";
import { useSettingsStore } from "@/stores/settings";
import Icon from "@/components/Icon/Icon.vue";
const { t } = useI18n();
const settingsStore = useSettingsStore();
const disabledChords = computed(
  () => settingsStore.settings.chordDictionary.disabled,
);
function deleteDisabled(value: string): void {
  settingsStore.updateSetting(
    "chordDictionary.disabled",
    disabledChords.value.filter((chord) => chord !== value),
  );
}
</script>
