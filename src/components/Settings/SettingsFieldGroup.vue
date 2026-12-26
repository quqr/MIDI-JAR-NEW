<template>
  <SettingsCollapse
    v-if="isVisible"
    :title="title"
    :icon="icon"
    :default-open="defaultOpen"
    :badge="badge"
    :open="isOpen"
    :section-id="sectionId"
    @update:open="$emit('update:open', $event)"
  >
    <slot v-if="slotPosition === 'before'" />
    <template v-for="field in visibleFields" :key="field.key">
      <div
        v-if="field.control === 'heading'"
        class="divider text-xs text-base-content/70"
        :data-setting-field="field.key"
      >
        {{ headingLabel(field) }}
      </div>
      <SettingsToggle
        v-else-if="field.control === 'toggle'"
        :data-setting-field="field.key"
        :model-value="booleanValue(field)"
        :label="label(field)"
        :description="description(field)"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <SettingsRange
        v-else-if="field.control === 'range'"
        :data-setting-field="field.key"
        :model-value="numberValue(field)"
        :label="label(field)"
        :description="description(field)"
        :min="rangeOf(field).min"
        :max="rangeOf(field).max"
        :step="rangeOf(field).step"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <SettingsColorPicker
        v-else-if="field.control === 'color'"
        :data-setting-field="field.key"
        :model-value="stringValue(field)"
        :label="label(field)"
        :description="description(field)"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <template v-else-if="field.control === 'themeAwareColor'">
        <SettingsColorPicker
          v-if="isCustomColorSource(field)"
          :data-setting-field="field.key"
          :model-value="stringValue(field)"
          :label="label(field)"
          :description="description(field)"
          :disabled="isDisabled(field)"
          @update:model-value="update(field, $event)"
        />
        <SettingsThemeColorPicker
          v-else
          :data-setting-field="field.key"
          :model-value="stringValue(field)"
          :label="themeAwareThemeLabel(field)"
          :disabled="isDisabled(field)"
          @update:model-value="update(field, $event)"
        />
      </template>
      <SettingsDualRange
        v-else-if="field.control === 'dualRange'"
        :data-setting-field="field.key"
        :label="label(field)"
        :description="description(field)"
        :options="optionsOf(field)"
        :from="
          (getPathValue(model, field.key) as
            | string
            | number
            | null
            | undefined) ?? undefined
        "
        :to="
          (getPathValue(model, field.dualToKey ?? '') as
            | string
            | number
            | null
            | undefined) ?? undefined
        "
        :disabled="isDisabled(field)"
        @update="updateDualRange(field, $event)"
      />
      <SettingsSelect
        v-else-if="field.control === 'select'"
        :data-setting-field="field.key"
        :model-value="(getPathValue(model, field.key) as string | number) ?? ''"
        :label="label(field)"
        :description="description(field)"
        :options="optionsOf(field)"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <SettingsRadioGroup
        v-else-if="field.control === 'radio'"
        :data-setting-field="field.key"
        :model-value="(getPathValue(model, field.key) as string | number) ?? ''"
        :label="label(field)"
        :description="description(field)"
        :options="optionsOf(field)"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <SettingsTextInput
        v-else-if="field.control === 'textInput'"
        :data-setting-field="field.key"
        :model-value="(getPathValue(model, field.key) as string) ?? ''"
        :label="label(field)"
        :description="description(field)"
        :disabled="isDisabled(field)"
        @update:model-value="update(field, $event)"
      />
      <component
        :is="widgetOf(field)"
        v-else-if="field.control === 'widget' && widgetOf(field)"
        :data-setting-field="field.key"
        :model-value="getPathValue(model, field.key)"
        :field="field"
        :disabled="isDisabled(field)"
        @update:model-value="updateWidget(field, $event)"
      />
    </template>
    <slot v-if="slotPosition !== 'before'" />
  </SettingsCollapse>
</template>
<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SettingsCollapse from "./SettingsCollapse.vue";
import SettingsColorPicker from "./SettingsColorPicker.vue";
import SettingsDualRange from "./SettingsDualRange.vue";
import SettingsRadioGroup from "./SettingsRadioGroup.vue";
import SettingsRange from "./SettingsRange.vue";
import SettingsSelect from "./SettingsSelect.vue";
import SettingsTextInput from "./SettingsTextInput.vue";
import SettingsThemeColorPicker from "./SettingsThemeColorPicker.vue";
import SettingsToggle from "./SettingsToggle.vue";
import { getPathValue, labelBaseKey } from "./schema";
import { getSettingsWidget } from "./widgets";
import type { IconName } from "@/components/Icon/types";
import type {
  SettingsFieldModel,
  SettingsFieldOption,
  SettingsFieldSchema,
  SettingsFieldValue,
} from "./schema";
interface Props {
  fields: readonly SettingsFieldSchema[];
  model: SettingsFieldModel;
  titleKey: string;
  icon?: IconName;
  i18nPrefix?: string;
  variant?: "standard" | "debug";
  slotPosition?: "before" | "after";
  defaultOpen?: boolean;
  open?: boolean;
  sectionId?: string;
  searchQuery?: string;
}
const props = withDefaults(defineProps<Props>(), {
  icon: undefined,
  i18nPrefix: "settings",
  variant: "standard",
  slotPosition: "after",
  defaultOpen: true,
  open: undefined,
  sectionId: undefined,
  searchQuery: "",
});
const emit = defineEmits<{
  (e: "update", key: string, value: SettingsFieldValue): void;
  (e: "update:open", value: boolean): void;
}>();
const { t, te, tm, rt } = useI18n();
const title = computed(() => t(props.titleKey));
const isVisible = computed(() => {
  const q = props.searchQuery.trim().toLowerCase();
  if (!q) return true;
  return title.value.toLowerCase().includes(q);
});
const isOpen = computed(() => {
  if (props.searchQuery.trim()) return true;
  return props.open;
});
const visibleFields = computed(() =>
  props.fields.filter((f) => !f.visibleWhen || f.visibleWhen(props.model)),
);
const badge = computed(
  () => visibleFields.value.filter((f) => f.control !== "heading").length,
);
function label(field: SettingsFieldSchema): string {
  const base = t(`${props.i18nPrefix}.${labelBaseKey(field)}`);
  return field.labelPrefixKey
    ? `${t(`${props.i18nPrefix}.${field.labelPrefixKey}`)} · ${base}`
    : base;
}
function headingLabel(field: SettingsFieldSchema): string {
  return field.labelKey ? t(`${props.i18nPrefix}.${field.labelKey}`) : "";
}
function description(field: SettingsFieldSchema): string | undefined {
  const hintKey = `${props.i18nPrefix}.${field.descriptionKey ?? `${labelBaseKey(field)}Hint`}`;
  return te(hintKey) ? t(hintKey) : undefined;
}
function themeAwareThemeLabel(field: SettingsFieldSchema): string {
  return t(`${props.i18nPrefix}.${labelBaseKey(field)}Theme`);
}
function isDisabled(field: SettingsFieldSchema): boolean {
  return field.disabledWhen?.(props.model) ?? false;
}
function isCustomColorSource(field: SettingsFieldSchema): boolean {
  return (
    getPathValue(props.model, field.sourceKey ?? `${field.key}Source`) ===
    "custom"
  );
}
function booleanValue(field: SettingsFieldSchema): boolean {
  const raw = getPathValue(props.model, field.key);
  return Boolean(raw ?? field.fallback ?? false);
}
function numberValue(field: SettingsFieldSchema): number {
  const raw = getPathValue(props.model, field.key);
  return Number(raw ?? field.fallback ?? 0);
}
function stringValue(field: SettingsFieldSchema): string {
  const raw = getPathValue(props.model, field.key);
  return (raw ?? field.fallback ?? "") as string;
}
function rangeOf(field: SettingsFieldSchema): {
  min: number;
  max: number;
  step: number;
} {
  if (props.variant === "debug" && field.debugMin !== undefined) {
    return {
      min: field.debugMin,
      max: field.debugMax ?? field.max ?? field.debugMin,
      step: field.debugStep ?? field.step ?? 1,
    };
  }
  return { min: field.min ?? 0, max: field.max ?? 100, step: field.step ?? 1 };
}
function resolveMessage(message: unknown): string {
  return rt(message as Parameters<typeof rt>[0]) as string;
}
function optionsOf(field: SettingsFieldSchema): SettingsFieldOption[] {
  if (field.options) return field.options;
  if (!field.optionsKey) return [];
  const record = tm(field.optionsKey) as Record<string, unknown> | undefined;
  if (!record) return [];
  return Object.entries(record)
    .filter(([key]) => !key.endsWith("Hint"))
    .map(([value, message]) => {
      const hintKey = `${field.optionsKey}.${value}Hint`;
      const option: SettingsFieldOption = {
        value,
        label: resolveMessage(message),
      };
      if (te(hintKey)) option.hint = t(hintKey);
      return option;
    });
}
function hookEmit(key: string, value: SettingsFieldValue | undefined): void {
  emit("update", key, value as SettingsFieldValue);
}
function update(field: SettingsFieldSchema, value: SettingsFieldValue): void {
  emit("update", field.key, value);
  field.onChange?.(value, props.model, hookEmit);
}
function updateWidget(field: SettingsFieldSchema, value: unknown): void {
  update(field, value as SettingsFieldValue);
}
function widgetOf(field: SettingsFieldSchema) {
  return field.widget ? getSettingsWidget(field.widget) : undefined;
}
function updateDualRange(
  field: SettingsFieldSchema,
  range: [string | number, string | number],
): void {
  hookEmit(field.key, range[0]);
  hookEmit(field.dualToKey ?? "", range[1]);
}
</script>
