<template>
  <SettingsFieldGroup
    :fields="fields"
    :model="modelValue"
    :title-key="titleKey"
    :icon="resolvedIcon"
    :i18n-prefix="i18nPrefix"
    :variant="variant"
    :open="open"
    :section-id="sectionId"
    :search-query="searchQuery"
    @update="forwardUpdate"
    @update:open="emit('update:open', $event)"
  />
</template>
<script setup lang="ts">
import { computed } from "vue";
import SettingsFieldGroup from "@/components/Settings/SettingsFieldGroup.vue";
import type { IconName } from "@/components/Icon/types";
import { notationFieldSchemas, notationGroupTitleKeys } from "./settingsSchema";
import type { NotationGroupKey } from "./settingsSchema";
interface Props {
  group: NotationGroupKey;
  modelValue: Record<string, unknown>;
  variant?: "standard" | "debug";
  titleKey?: string;
  icon?: IconName;
  i18nPrefix?: string;
  open?: boolean;
  sectionId?: string;
  searchQuery?: string;
}
const props = withDefaults(defineProps<Props>(), {
  variant: "standard",
  titleKey: undefined,
  icon: undefined,
  i18nPrefix: "settings.notationSettings",
  open: undefined,
  sectionId: undefined,
  searchQuery: "",
});
const emit = defineEmits<{
  (e: "update", key: string, value: boolean | number | string | null): void;
  (e: "update:open", value: boolean): void;
}>();
const fields = computed(() => notationFieldSchemas[props.group]);
const groupIcons: Record<NotationGroupKey, IconName> = {
  display: "eye",
  layout: "layout",
  style: "palette",
};
const titleKey = computed(
  () =>
    props.titleKey ??
    `settings.notationSettings.${notationGroupTitleKeys[props.group]}`,
);
const resolvedIcon = computed(() => props.icon ?? groupIcons[props.group]);
function forwardUpdate(key: string, value: boolean | number | string | null) {
  emit("update", key, value);
}
</script>
