<template>
  <ul class="flex flex-col gap-2">
    <li
      v-for="[chordType, alias] in aliases"
      :key="chordType"
      class="flex items-center justify-between rounded-lg bg-base-200/50 p-2"
    >
      <div class="flex items-center gap-2">
        <code class="rounded-md bg-base-200 px-2 py-0.5 text-sm">{{
          chordType
        }}</code>
        <Icon name="angle-right" size="14" />
        <code class="rounded-md bg-base-200 px-2 py-0.5 text-sm">{{
          alias
        }}</code>
      </div>
      <div class="flex gap-1">
        <RouterLink
          :to="`/chord-dictionary/${encodeURIComponent(`C${chordType}`)}`"
          class="btn btn-ghost btn-sm btn-square"
        >
          <Icon name="dictionary" size="14" />
        </RouterLink>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square text-error"
          :aria-label="t('common.delete')"
          @click="deleteAlias(chordType)"
        >
          <Icon name="trash" size="14" />
        </button>
      </div>
    </li>
    <li v-if="!aliases.length">
      <span class="text-sm text-base-content/70">
        {{ t("settings.chordDictionarySettings.noPreferredAliases") }}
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
const aliases = computed(() => settingsStore.settings.chordDictionary.aliases);
function deleteAlias(value: string): void {
  settingsStore.updateSetting(
    "chordDictionary.aliases",
    aliases.value.filter(([chordType]) => chordType !== value),
  );
}
</script>
