<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex-none px-2 pb-2 pt-1">
      <label
        class="input input-sm input-bordered flex w-full items-center gap-1.5 rounded-lg bg-base-100"
      >
        <Icon
          name="search"
          :size="14"
          class="shrink-0 text-base-content/50"
          aria-hidden="true"
        />
        <input
          ref="searchInput"
          :value="query"
          type="search"
          class="grow min-w-0"
          :placeholder="t('settings.searchPlaceholder')"
          :aria-label="t('settings.searchLabel')"
          :title="t('settings.searchShortcutHint')"
          @input="onInput"
          @keydown.esc.stop.prevent="onEscape"
        />
        <kbd
          v-if="!hasSearch"
          class="kbd kbd-xs hidden text-base-content/50 lg:inline-flex"
        >
          Ctrl K
        </kbd>
      </label>
    </div>

    <div
      v-if="hasSearch"
      class="min-h-0 flex-1 overflow-y-auto px-2 pb-2"
      role="list"
      :aria-label="t('settings.searchResults')"
    >
      <p
        v-if="results.length === 0"
        class="px-2 py-4 text-sm text-base-content/60"
      >
        {{ t("settings.searchEmpty", { query: trimmedQuery }) }}
      </p>
      <button
        v-for="result in results"
        :key="result.id"
        type="button"
        role="listitem"
        class="flex w-full flex-col gap-0.5 rounded-lg px-3 py-2 text-left hover:bg-base-300 focus-visible:bg-base-300"
        @click="$emit('select', result)"
      >
        <span class="break-words text-sm font-medium">
          {{ entryLabel(result) }}
        </span>
        <span class="break-words text-xs text-base-content/60">
          {{ entryMeta(result) }}
        </span>
      </button>
    </div>

    <nav
      v-else
      class="min-h-0 flex-1 overflow-y-auto overflow-x-clip px-2 pb-2"
      :aria-label="t('settings.navigation')"
    >
      <div v-for="group in SETTINGS_GROUP_ORDER" :key="group" class="mb-1">
        <button
          type="button"
          class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-xs font-semibold uppercase tracking-wider text-base-content/60 transition-colors hover:bg-base-300/60 hover:text-base-content/80"
          :aria-expanded="!collapsed[group]"
          :aria-controls="groupListId(group)"
          data-testid="settings-group-toggle"
          @click="toggleGroup(group)"
        >
          <span class="flex-1 text-left">
            {{ t(SETTINGS_GROUP_LABELS[group]) }}
          </span>
          <Icon
            :name="collapsed[group] ? 'chevron-down' : 'chevron-up'"
            :size="14"
            aria-hidden="true"
          />
        </button>
        <ul
          v-show="!collapsed[group]"
          :id="groupListId(group)"
          class="flex flex-col gap-0.5 pt-0.5"
        >
          <li v-for="item in getSettingsItemsByGroup(group)" :key="item.to">
            <RouterLink :to="item.to" custom v-slot="{ href, navigate }">
              <a
                :href="href"
                class="relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors"
                :class="
                  isActive(item.to)
                    ? 'active bg-primary/10 font-semibold text-primary before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:rounded-full before:bg-primary'
                    : 'font-medium text-base-content/70 hover:bg-base-300'
                "
                :aria-current="isActive(item.to) ? 'page' : undefined"
                @click="onNavigate($event, navigate)"
              >
                <Icon :name="item.icon" :size="18" aria-hidden="true" />
                <span class="truncate">{{ t(item.labelKey) }}</span>
              </a>
            </RouterLink>
          </li>
        </ul>
      </div>
    </nav>
  </div>
</template>
<script setup lang="ts">
import { computed, reactive, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute } from "vue-router";
import { RouterLink } from "vue-router";
import Icon from "@/components/Icon/Icon.vue";
import {
  getSettingsItemsByGroup,
  SETTINGS_GROUP_LABELS,
  SETTINGS_GROUP_ORDER,
} from "@/settings/registry";
import type { SettingsGroupId } from "@/settings/types";
import { settingsEntryDescription, settingsEntryLabel } from "../searchIndex";
import type { SearchTranslator, SettingsSearchEntry } from "../searchIndex";

const props = defineProps<{
  query: string;
  results: readonly SettingsSearchEntry[];
}>();
const emit = defineEmits<{
  (e: "update:query", value: string): void;
  (e: "select", entry: SettingsSearchEntry): void;
  (e: "navigate"): void;
}>();

const { t, te } = useI18n();
const route = useRoute();
const uid = useId();
const searchInput = ref<HTMLInputElement | null>(null);
const collapsed = reactive<Record<SettingsGroupId, boolean>>({
  appearance: false,
  score: false,
  sound: false,
  practice: false,
});
const trimmedQuery = computed(() => props.query.trim());
const hasSearch = computed(() => trimmedQuery.value.length > 0);
const searchTranslator: SearchTranslator = {
  t: (key: string) => t(key),
  te: (key: string) => te(key),
};

function groupListId(group: SettingsGroupId): string {
  return `settings-group-${uid}-${group}`;
}

function toggleGroup(group: SettingsGroupId): void {
  collapsed[group] = !collapsed[group];
}

function onInput(event: Event): void {
  const target = event.target as HTMLInputElement | null;
  emit("update:query", target?.value ?? "");
}

function onEscape(): void {
  emit("update:query", "");
  searchInput.value?.focus();
}

function onNavigate(
  event: MouseEvent,
  navigate: (event?: MouseEvent) => void,
): void {
  navigate(event);
  emit("navigate");
}

function entryLabel(entry: SettingsSearchEntry): string {
  return settingsEntryLabel(entry, searchTranslator);
}

function entryMeta(entry: SettingsSearchEntry): string {
  const pageLabel = t(entry.pageLabelKey);
  const sectionLabel =
    entry.sectionLabelKey && te(entry.sectionLabelKey)
      ? t(entry.sectionLabelKey)
      : "";
  const description = settingsEntryDescription(entry, searchTranslator);
  const parts = [pageLabel];
  if (sectionLabel && sectionLabel !== pageLabel) parts.push(sectionLabel);
  if (description) parts.push(description);
  return parts.join(" · ");
}

function isActive(to: string): boolean {
  if (to === "/settings/general")
    return route.path === "/settings/general" || route.path === "/settings";
  if (to === "/settings/chords")
    return (
      route.path.startsWith("/settings/chords") &&
      route.path !== "/settings/chords"
    );
  return route.path.startsWith(to);
}

function focusSearch(): void {
  searchInput.value?.focus();
}

defineExpose({ focusSearch });
</script>
