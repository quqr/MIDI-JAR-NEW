<template>
  <SettingsSection :show-reset="true" :on-reset="() => store.resetSettings()">
    <div class="flex flex-col gap-3 p-2">
      <SettingsFieldGroup
        v-for="(layer, i) in visibleLayers"
        :key="layer.id"
        :fields="layerFields[i]"
        :model="layerModels[i]"
        :title-key="layer.titleKey"
        :icon="layer.icon"
        i18n-prefix="WaterfallPiano"
        :section-id="`waterfall-${layer.id}`"
        @update="(key, value) => updateLayer(layer, key, value)"
      >
        <BackgroundImageSetting
          v-if="layer.id === 'background'"
          data-setting-field="backgroundImage"
        />
      </SettingsFieldGroup>
    </div>
  </SettingsSection>
</template>
<script setup lang="ts">
import { computed, toRaw } from "vue";
import { useWaterfallPianoStore } from "../stores/WaterfallPiano";
import { setValueByPath } from "@/helpers";
import { SettingsFieldGroup, SettingsSection } from "@/components/Settings";
import { LAYERS, layerSectionOf, layerSections } from "../settingsSchema";
import type { LayerGroupSchema } from "../settingsSchema";
import BackgroundImageSetting from "./BackgroundImageSetting.vue";
const props = defineProps<{
  showAdvanced?: boolean;
}>();
const store = useWaterfallPianoStore();
const settings = computed(() => store.settings);
const visibleLayers: readonly LayerGroupSchema[] = props.showAdvanced
  ? LAYERS
  : LAYERS.map((layer) => ({
      ...layer,
      fields: layer.fields.filter((e) => !e.advanced),
    }));
const layerFields = computed(() =>
  visibleLayers.map((layer) => layer.fields.map((entry) => entry.field)),
);
const layerModels = computed<Record<string, unknown>[]>(() =>
  visibleLayers.map((layer) => {
    const model: Record<string, unknown> = {};
    for (const section of layerSections(layer)) {
      Object.assign(model, settings.value[section]);
    }
    return model;
  }),
);
type FieldValue = boolean | number | string | null | undefined;
function updateLayer(
  layer: LayerGroupSchema,
  key: string,
  value: FieldValue,
): void {
  const section = layerSectionOf(layer, key);
  if (!section) return;
  if (!key.includes(".")) {
    store.updateSetting(section, key as never, value);
    return;
  }
  const [outer, ...rest] = key.split(".");
  const base =
    (store.settings[section] as Record<string, unknown>)[outer] ?? {};
  const clone = structuredClone(toRaw(base)) as Record<string, unknown>;
  setValueByPath(clone, rest.join("."), value);
  store.updateSetting(section, outer as never, clone);
}
</script>
