<template>
  <SettingsPage
    v-if="moduleIndex >= 0"
    :schema="pageSchema"
    i18n-prefix="settings.chordDisplaySettings"
  />
  <div
    v-else
    class="mx-auto max-w-3xl px-4 py-6 text-sm text-base-content/70 md:px-6"
  >
    {{ t("settings.chordDisplaySettings.moduleNotFound") }}
  </div>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { useSettingsStore } from "@/stores/settings";
import { SettingsPage } from "@/components/Settings";
import { buildChordDisplayModuleSchema } from "./moduleSchema";

const props = withDefaults(
  defineProps<{
    moduleId?: string;
  }>(),
  {},
);
const route = useRoute();
const { t } = useI18n();
const settingsStore = useSettingsStore();
const routeModuleId = computed(() => route.params.moduleId as string);
const moduleId = computed(() => props.moduleId || routeModuleId.value);
const moduleIndex = computed(() =>
  settingsStore.settings.chordDisplay.findIndex((m) => m.id === moduleId.value),
);
const pageSchema = computed(() =>
  buildChordDisplayModuleSchema(moduleIndex.value, moduleId.value),
);
</script>
