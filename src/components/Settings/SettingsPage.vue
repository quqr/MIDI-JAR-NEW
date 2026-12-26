<template>
  <div
    ref="rootRef"
    class="mx-auto flex w-full max-w-5xl items-start gap-8 px-4 py-5 md:px-6 md:py-6 lg:px-8"
  >
    <div class="min-w-0 max-w-3xl flex-1 space-y-5">
      <section
        v-for="section in visibleSections"
        :id="sectionElementId(section.id)"
        :key="section.id"
        :data-setting-section="section.id"
        class="scroll-mt-4 overflow-hidden rounded-2xl border border-base-content/10 bg-base-100/70 shadow-sm"
      >
        <header
          class="flex items-start gap-3 border-b border-base-content/10 px-4 py-3.5 md:px-5 md:py-4"
        >
          <div
            v-if="section.icon"
            class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
          >
            <Icon :name="section.icon" :size="18" aria-hidden="true" />
          </div>
          <div class="min-w-0 flex-1">
            <h2 class="text-base font-semibold">{{ t(section.titleKey) }}</h2>
            <p
              v-if="sectionDescription(section)"
              class="mt-0.5 text-xs leading-relaxed text-base-content/60"
            >
              {{ sectionDescription(section) }}
            </p>
          </div>
        </header>
        <div class="divide-y divide-base-content/10 px-4 md:px-5">
          <div
            v-for="field in visibleFields(section)"
            :key="field.key"
            :data-setting-field="field.key"
            class="py-3.5 md:py-4"
            :class="[
              isStack(field)
                ? 'space-y-3'
                : 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-6',
              field.control === 'heading' ? 'py-1 md:py-1' : '',
            ]"
          >
            <div
              v-if="field.control === 'heading'"
              class="divider m-0 w-full text-xs text-base-content/60"
            >
              {{ headingLabel(field) }}
            </div>
            <template v-else>
              <div
                v-if="!field.hideLabel"
                class="min-w-0"
                :class="isStack(field) ? '' : 'sm:flex-1'"
              >
                <div class="flex items-center gap-1.5">
                  <label
                    v-if="isNativeField(field)"
                    :for="controlId(section.id, field.key)"
                    class="text-sm font-medium"
                  >
                    {{ fieldLabel(field) }}
                  </label>
                  <span v-else class="text-sm font-medium">
                    {{ fieldLabel(field) }}
                  </span>
                  <button
                    v-if="isFieldModified(field)"
                    type="button"
                    class="btn btn-ghost btn-xs btn-square text-base-content/50 hover:text-error focus-visible:text-error"
                    :aria-label="resetFieldLabel(field)"
                    :title="resetFieldLabel(field)"
                    :data-testid="`reset-field-${field.key}`"
                    @click="resetField(field)"
                  >
                    <Icon name="reset" :size="14" aria-hidden="true" />
                  </button>
                </div>
                <p
                  v-if="fieldDescription(field)"
                  class="mt-0.5 text-xs leading-relaxed text-base-content/60"
                >
                  {{ fieldDescription(field) }}
                </p>
              </div>
              <div v-else class="flex items-start justify-between gap-2">
                <p
                  v-if="fieldDescription(field)"
                  class="text-xs leading-relaxed text-base-content/60"
                >
                  {{ fieldDescription(field) }}
                </p>
                <button
                  v-if="isFieldModified(field)"
                  type="button"
                  class="btn btn-ghost btn-xs btn-square shrink-0 text-base-content/50 hover:text-error focus-visible:text-error"
                  :aria-label="resetFieldLabel(field)"
                  :title="resetFieldLabel(field)"
                  :data-testid="`reset-field-${field.key}`"
                  @click="resetField(field)"
                >
                  <Icon name="reset" :size="14" aria-hidden="true" />
                </button>
              </div>
              <div
                :class="
                  isStack(field) ? 'w-full' : 'w-full sm:w-64 sm:shrink-0'
                "
              >
                <input
                  v-if="field.control === 'toggle'"
                  :id="controlId(section.id, field.key)"
                  type="checkbox"
                  class="toggle toggle-primary"
                  role="switch"
                  :checked="booleanValue(field)"
                  :disabled="isFieldDisabled(field)"
                  :aria-label="fieldLabel(field)"
                  @change="onToggle(field, $event)"
                />
                <select
                  v-else-if="field.control === 'select'"
                  :id="controlId(section.id, field.key)"
                  class="select select-bordered select-sm w-full"
                  :value="(rawValue(field) as string | number) ?? ''"
                  :disabled="isFieldDisabled(field)"
                  :aria-label="fieldLabel(field)"
                  @change="onSelect(field, $event)"
                >
                  <option
                    v-for="option in optionsOf(field)"
                    :key="option.value"
                    :value="option.value"
                  >
                    {{ option.label }}
                  </option>
                </select>
                <SettingsRadioGroup
                  v-else-if="field.control === 'radio'"
                  :model-value="(rawValue(field) as string | number) ?? ''"
                  :options="optionsOf(field)"
                  :disabled="isFieldDisabled(field)"
                  @update:model-value="onWidgetUpdate(field, $event)"
                />
                <SettingsRange
                  v-else-if="field.control === 'range'"
                  :model-value="numberValue(field)"
                  :min="field.min ?? 0"
                  :max="field.max ?? 100"
                  :step="field.step ?? 1"
                  :disabled="isFieldDisabled(field)"
                  @update:model-value="onWidgetUpdate(field, $event)"
                />
                <SettingsColorPicker
                  v-else-if="field.control === 'color'"
                  :model-value="stringValue(field)"
                  :disabled="isFieldDisabled(field)"
                  @update:model-value="onWidgetUpdate(field, $event)"
                />
                <template v-else-if="field.control === 'themeAwareColor'">
                  <SettingsColorPicker
                    v-if="isCustomColorSource(field)"
                    :model-value="stringValue(field)"
                    :disabled="isFieldDisabled(field)"
                    @update:model-value="onWidgetUpdate(field, $event)"
                  />
                  <SettingsThemeColorPicker
                    v-else
                    :model-value="stringValue(field)"
                    @update:model-value="onWidgetUpdate(field, $event)"
                  />
                </template>
                <SettingsTextInput
                  v-else-if="field.control === 'textInput'"
                  :model-value="stringValue(field)"
                  :disabled="isFieldDisabled(field)"
                  @update:model-value="onWidgetUpdate(field, $event)"
                />
                <SettingsDualRange
                  v-else-if="field.control === 'dualRange'"
                  :options="optionsOf(field)"
                  :from="rawValue(field) as string | number | null | undefined"
                  :to="dualToValue(field)"
                  :disabled="isFieldDisabled(field)"
                  @update="onDualRange(field, $event)"
                />
                <component
                  :is="widgetFor(field)"
                  v-else-if="field.control === 'widget' && widgetFor(field)"
                  :id="controlId(section.id, field.key)"
                  :model-value="rawValue(field)"
                  :field="field"
                  :disabled="isFieldDisabled(field)"
                  @update:model-value="onWidgetUpdate(field, $event)"
                />
              </div>
            </template>
          </div>
        </div>
      </section>
    </div>
    <aside
      v-if="visibleSections.length > 1"
      class="sticky top-4 hidden w-44 shrink-0 self-start xl:block"
    >
      <nav :aria-label="t('settings.tocLabel')">
        <p
          class="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-base-content/50"
        >
          {{ t("settings.tocLabel") }}
        </p>
        <ul class="space-y-0.5 border-l border-base-content/10">
          <li v-for="section in visibleSections" :key="section.id">
            <button
              type="button"
              class="-ml-px block w-full border-l-2 px-3 py-1.5 text-left text-xs transition-colors"
              :class="
                activeSection === section.id
                  ? 'border-primary font-medium text-primary'
                  : 'border-transparent text-base-content/60 hover:text-base-content'
              "
              :aria-current="activeSection === section.id ? 'true' : undefined"
              @click="scrollToSection(section.id)"
            >
              {{ t(section.titleKey) }}
            </button>
          </li>
        </ul>
      </nav>
    </aside>
  </div>
</template>
<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import SettingsColorPicker from "./SettingsColorPicker.vue";
import SettingsDualRange from "./SettingsDualRange.vue";
import SettingsRadioGroup from "./SettingsRadioGroup.vue";
import SettingsRange from "./SettingsRange.vue";
import SettingsTextInput from "./SettingsTextInput.vue";
import SettingsThemeColorPicker from "./SettingsThemeColorPicker.vue";
import { getSettingsWidget } from "./widgets";
import { registerBuiltinSettingsWidgets } from "./builtinWidgets";
import { getPathValue, labelBaseKey } from "./schema";
import { setValueByPath } from "@/helpers/object";
import type {
  SettingsFieldModel,
  SettingsFieldOption,
  SettingsFieldSchema,
  SettingsFieldValue,
} from "./schema";
import type {
  SettingsPageSchema,
  SettingsPageSectionSchema,
} from "./pageSchema";
import {
  getSetting,
  isSettingModified,
  resetSettingField,
  setSetting,
} from "@/settings/service";
import { showToast } from "@/composables/useToast";

const props = withDefaults(
  defineProps<{
    schema: SettingsPageSchema;
    i18nPrefix?: string;
  }>(),
  { i18nPrefix: "settings" },
);

registerBuiltinSettingsWidgets();

const { t, te, tm } = useI18n();
const uid = useId();
const rootRef = ref<HTMLElement | null>(null);
const activeSection = ref<string>("");

const pageModel = computed<SettingsFieldModel>(() => {
  const model: Record<string, unknown> = {};
  for (const section of props.schema.sections) {
    for (const field of section.fields) {
      if (!field.path) continue;
      const value = getSetting(field.path);
      if (value !== undefined) {
        // 字段 key 允许带点（如 hitLine.visible），供 visibleWhen 读取嵌套结构
        setValueByPath(model, field.key, value);
      }
    }
  }
  return model;
});

const visibleSections = computed(() =>
  props.schema.sections.filter((section) => visibleFields(section).length > 0),
);

watch(
  visibleSections,
  (sections) => {
    if (!sections.some((section) => section.id === activeSection.value)) {
      activeSection.value = sections[0]?.id ?? "";
    }
  },
  { immediate: true },
);

function sectionElementId(sectionId: string): string {
  return `${uid}-${sectionId}`;
}

function controlId(sectionId: string, fieldKey: string): string {
  return `${uid}-${sectionId}-${fieldKey}`;
}

function visibleFields(
  section: SettingsPageSectionSchema,
): SettingsFieldSchema[] {
  return section.fields.filter(
    (field) => !field.visibleWhen || field.visibleWhen(pageModel.value),
  );
}

function sectionDescription(
  section: SettingsPageSectionSchema,
): string | undefined {
  if (!section.descriptionKey || !te(section.descriptionKey)) return undefined;
  return t(section.descriptionKey);
}

function fieldLabel(field: SettingsFieldSchema): string {
  if (field.labelI18nKey) {
    const base = t(field.labelI18nKey);
    return field.labelPrefixKey
      ? `${t(`${props.i18nPrefix}.${field.labelPrefixKey}`)} · ${base}`
      : base;
  }
  const base = t(`${props.i18nPrefix}.${labelBaseKey(field)}`);
  return field.labelPrefixKey
    ? `${t(`${props.i18nPrefix}.${field.labelPrefixKey}`)} · ${base}`
    : base;
}

function headingLabel(field: SettingsFieldSchema): string {
  if (field.labelI18nKey) return t(field.labelI18nKey);
  return field.labelKey ? t(`${props.i18nPrefix}.${field.labelKey}`) : "";
}

function fieldDescription(field: SettingsFieldSchema): string | undefined {
  const hintKey =
    field.descriptionI18nKey ??
    `${props.i18nPrefix}.${field.descriptionKey ?? `${labelBaseKey(field)}Hint`}`;
  return te(hintKey) ? t(hintKey) : undefined;
}

function optionsOf(field: SettingsFieldSchema): SettingsFieldOption[] {
  if (field.options) {
    return field.options.map((option) => ({
      ...option,
      label: option.labelKey ? t(option.labelKey) : option.label,
    }));
  }
  if (!field.optionsKey) return [];
  const record = tm(field.optionsKey) as Record<string, unknown> | undefined;
  if (!record) return [];
  return Object.entries(record)
    .filter(
      ([key, value]) => typeof value === "string" && !key.endsWith("Hint"),
    )
    .map(([value, message]) => {
      const hintKey = `${field.optionsKey}.${value}Hint`;
      const option: SettingsFieldOption = {
        value,
        label: message as string,
      };
      if (te(hintKey)) option.hint = t(hintKey);
      return option;
    });
}

function numberValue(field: SettingsFieldSchema): number {
  const raw = rawValue(field);
  return Number(raw ?? field.fallback ?? 0);
}

function stringValue(field: SettingsFieldSchema): string {
  const raw = rawValue(field);
  return (raw ?? field.fallback ?? "") as string;
}

function isCustomColorSource(field: SettingsFieldSchema): boolean {
  return (
    getPathValue(pageModel.value, field.sourceKey ?? `${field.key}Source`) ===
    "custom"
  );
}

function dualToValue(field: SettingsFieldSchema): string | number | undefined {
  if (field.dualToPath) {
    const raw = getSetting(field.dualToPath);
    return (raw as string | number | null | undefined) ?? undefined;
  }
  if (field.dualToKey) {
    const raw = getPathValue(pageModel.value, field.dualToKey);
    return (raw as string | number | null | undefined) ?? undefined;
  }
  return undefined;
}

function rawValue(field: SettingsFieldSchema): unknown {
  return field.path ? getSetting(field.path) : undefined;
}

function isFieldModified(field: SettingsFieldSchema): boolean {
  return field.path ? isSettingModified(field.path) : false;
}

function resetFieldLabel(field: SettingsFieldSchema): string {
  return t("settings.resetFieldLabel", { label: fieldLabel(field) });
}

function isStack(field: SettingsFieldSchema): boolean {
  return field.layout === "stack";
}

function isNativeField(field: SettingsFieldSchema): boolean {
  return field.control === "toggle" || field.control === "select";
}

function isFieldDisabled(field: SettingsFieldSchema): boolean {
  return field.disabledWhen?.(pageModel.value) ?? false;
}

function booleanValue(field: SettingsFieldSchema): boolean {
  return Boolean(rawValue(field) ?? field.fallback ?? false);
}

function widgetFor(field: SettingsFieldSchema) {
  return field.widget ? getSettingsWidget(field.widget) : undefined;
}

function findFieldByKey(key: string): SettingsFieldSchema | undefined {
  for (const section of props.schema.sections) {
    const found = section.fields.find((field) => field.key === key);
    if (found) return found;
  }
  return undefined;
}

function hookEmit(key: string, value: SettingsFieldValue | undefined): void {
  const target = findFieldByKey(key);
  if (target?.path) setSetting(target.path, value);
}

function updateField(
  field: SettingsFieldSchema,
  value: SettingsFieldValue | unknown,
): void {
  if (!field.path) return;
  setSetting(field.path, value);
  field.onChange?.(value as SettingsFieldValue, pageModel.value, hookEmit);
}

function onToggle(field: SettingsFieldSchema, event: Event): void {
  const target = event.target as HTMLInputElement | null;
  if (target) updateField(field, target.checked);
}

function onSelect(field: SettingsFieldSchema, event: Event): void {
  const target = event.target as HTMLSelectElement | null;
  if (!target) return;
  if (field.valueType === "number" && target.value !== "") {
    const numeric = Number(target.value);
    updateField(field, Number.isFinite(numeric) ? numeric : target.value);
    return;
  }
  updateField(field, target.value);
}

function onDualRange(
  field: SettingsFieldSchema,
  range: [string | number, string | number],
): void {
  if (field.path) setSetting(field.path, range[0]);
  if (field.dualToPath) setSetting(field.dualToPath, range[1]);
}

function onWidgetUpdate(field: SettingsFieldSchema, value: unknown): void {
  updateField(field, value);
}

function resetField(field: SettingsFieldSchema): void {
  if (!field.path) return;
  resetSettingField(field.path);
  field.onChange?.(
    rawValue(field) as SettingsFieldValue,
    pageModel.value,
    hookEmit,
  );
  showToast(t("settings.resetFieldDone", { label: fieldLabel(field) }), {
    type: "success",
  });
}

function scrollToSection(sectionId: string): void {
  activeSection.value = sectionId;
  const target = rootRef.value?.querySelector<HTMLElement>(
    `[data-setting-section="${sectionId}"]`,
  );
  target?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}
</script>
