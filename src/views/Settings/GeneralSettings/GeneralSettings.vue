<template>
  <SettingsSection>
    <div class="grid grid-cols-1 gap-4 m-4">
      <SettingsFieldGroup
        :fields="generalGroup.fields"
        :model="model"
        :title-key="generalGroup.titleKey"
        :icon="generalGroup.icon"
        i18n-prefix="settings.generalSettings"
        @update="update"
      >
        <SettingsCollapse
          data-setting-field="theme"
          :title="t('settings.generalSettings.theme')"
          icon="palette"
          :default-open="true"
        >
          <p class="text-sm text-base-content/70 mb-4">
            {{ t("settings.generalSettings.themeHint") }}
          </p>
          <ThemePicker />
        </SettingsCollapse>
        <SettingsCollapse
          data-setting-field="toneSource"
          :title="t('settings.generalSettings.toneSource')"
          icon="music"
          :default-open="true"
        >
          <p class="text-sm text-base-content/70 mb-4">
            {{ t("settings.generalSettings.toneSourceHint") }}
          </p>
          <select
            class="select select-bordered w-full max-w-md"
            :value="toneSource"
            :aria-label="t('settings.generalSettings.toneSource')"
            @change="onToneSourceChange"
          >
            <option
              v-for="option in toneSourceOptions"
              :key="option.value"
              :value="option.value"
            >
              {{ option.label }}
            </option>
          </select>
        </SettingsCollapse>
      </SettingsFieldGroup>
    </div>
  </SettingsSection>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingsStore } from "@/stores/settings";
import { useVstStore } from "@/stores/vst";
import { isTauri } from "@/utils/tauri";
import type { ToneSource } from "@/types/vst";
import {
  SettingsCollapse,
  SettingsFieldGroup,
  SettingsSection,
} from "@/components/Settings";
import type {
  SettingsFieldModel,
  SettingsGroupSchema,
} from "@/components/Settings/schema";
import ThemePicker from "@/components/ThemePicker.vue";
const { t, locale } = useI18n();
const settingsStore = useSettingsStore();
const vstStore = useVstStore();
const inDesktop = isTauri();
const generalGroup: SettingsGroupSchema = {
  titleKey: "settings.generalSettings.language",
  icon: "translate",
  fields: [
    {
      key: "language",
      control: "select",
      options: [
        { label: "English", value: "en" },
        { label: "简体中文", value: "zh" },
      ],
    },
    {
      key: "showFps",
      control: "toggle",
    },
  ],
};
const model = computed(
  () => settingsStore.settings.general as unknown as SettingsFieldModel,
);
const toneSource = computed(() => vstStore.toneSource);
const toneSourceOptions = computed<{ value: ToneSource; label: string }[]>(
  () =>
    inDesktop
      ? [
          { value: "piano", label: t("vst.sourcePiano") },
          { value: "vst", label: t("vst.sourceVst") },
          { value: "none", label: t("vst.sourceNone") },
        ]
      : [
          { value: "piano", label: t("vst.sourcePiano") },
          { value: "none", label: t("vst.sourceNone") },
        ],
);
function onToneSourceChange(event: Event) {
  const target = event.target as HTMLSelectElement | null;
  if (!target) return;
  void vstStore.setToneSource(target.value as ToneSource);
}
function update(key: string, value: boolean | number | string | null) {
  settingsStore.updateSetting(`general.${key}`, value);
  if (key === "language") locale.value = value as "en" | "zh";
}
</script>
