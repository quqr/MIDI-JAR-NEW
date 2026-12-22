<template>
  <div class="flex h-full w-full min-h-0">
    <aside
      class="flex flex-col flex-none w-16 sm:w-64 min-h-0 border-r border-base-content/10 bg-base-200/40"
    >
      <div
        class="flex-none px-3 py-2.5 text-sm font-semibold text-base-content/80 max-sm:hidden"
      >
        {{ $t("settings.title") }}
      </div>
      <div class="flex-none px-2 pb-2 max-sm:hidden">
        <label
          class="input input-sm input-bordered flex items-center gap-1.5 w-full rounded-lg bg-base-100"
        >
          <Icon
            name="search"
            :size="14"
            class="text-base-content/50 shrink-0"
            aria-hidden="true"
          />
          <input
            v-model="searchQuery"
            type="search"
            class="grow min-w-0"
            :placeholder="t('settings.searchPlaceholder')"
            :aria-label="t('settings.searchLabel')"
            @keydown.esc="clearSearch"
          />
        </label>
      </div>

      <ul
        v-if="!hasSearch"
        class="menu w-full grow gap-1 pt-1 overflow-y-auto overflow-x-clip"
        :aria-label="t('settings.navigation')"
      >
        <template v-for="group in groupOrder" :key="group">
          <li
            v-if="getItemsForGroup(group).length > 0"
            class="menu-title max-sm:hidden text-xs font-semibold uppercase tracking-wider text-base-content/70 px-4 pt-3 pb-1"
          >
            {{ t(groupLabels[group]) }}
          </li>
          <li v-for="item in getItemsForGroup(group)" :key="item.to">
            <RouterLink :to="item.to" custom v-slot="{ href, navigate }">
              <a
                :href="href"
                class="rounded-lg text-sm font-medium max-sm:tooltip max-sm:tooltip-right"
                :class="
                  isActive(item.to)
                    ? 'active bg-primary/10 text-primary font-semibold'
                    : 'text-base-content/70 hover:bg-base-300'
                "
                :data-tip="t(item.labelKey)"
                :aria-current="isActive(item.to) ? 'page' : undefined"
                @click="navigate"
              >
                <Icon :name="item.icon" :size="20" aria-hidden="true" />
                <span class="max-sm:hidden">{{ t(item.labelKey) }}</span>
              </a>
            </RouterLink>
          </li>
        </template>
      </ul>
      <div
        v-else
        class="flex-1 min-h-0 overflow-y-auto px-2 pb-2"
        role="list"
        :aria-label="t('settings.searchResults')"
      >
        <p
          v-if="searchResults.length === 0"
          class="px-2 py-4 text-sm text-base-content/60"
        >
          {{ t("settings.searchEmpty", { query: trimmedQuery }) }}
        </p>
        <button
          v-for="result in searchResults"
          :key="result.id"
          type="button"
          role="listitem"
          class="w-full text-left rounded-lg px-3 py-2 hover:bg-base-300 focus-visible:bg-base-300 flex flex-col gap-0.5"
          @click="openSearchResult(result)"
        >
          <span class="text-sm font-medium break-words">
            {{ entryLabel(result) }}
          </span>
          <span class="text-xs text-base-content/60 break-words">
            {{ entryMeta(result) }}
          </span>
        </button>
      </div>
    </aside>
    <div class="flex flex-col flex-1 min-w-0 min-h-0">
      <div class="navbar w-full flex-none min-h-10">
        <div class="px-4 text-lg font-semibold max-sm:hidden">
          {{ $t("settings.title") }}
        </div>
        <div class="px-3 text-lg font-semibold sm:hidden">
          {{ currentSectionLabel }}
        </div>
        <div class="flex-1"></div>
        <button
          class="btn btn-sm btn-ghost gap-1 text-base-content/70 hover:text-error"
          :aria-label="resetCurrentLabel"
          :disabled="!currentResetScope"
          :title="
            !currentResetScope
              ? t('settings.resetNotAvailable')
              : resetCurrentLabel
          "
          @click="handleResetCurrent"
        >
          <Icon name="reset" :size="16" aria-hidden="true" />
          <span class="hidden sm:inline">{{ resetCurrentLabel }}</span>
        </button>
        <button
          class="btn btn-sm btn-ghost gap-1 text-base-content/70 hover:text-error"
          :aria-label="t('settings.resetAll')"
          @click="handleResetAll"
        >
          <Icon name="trash" :size="16" aria-hidden="true" />
          <span class="hidden sm:inline">{{ t("settings.resetAll") }}</span>
        </button>
      </div>
      <div
        ref="contentRef"
        class="flex-1 min-h-0 overflow-y-auto flex flex-col"
      >
        <RouterView />
      </div>
    </div>
    <dialog
      ref="resetDialog"
      class="modal"
      aria-labelledby="reset-dialog-title"
    >
      <div class="modal-box">
        <h3 id="reset-dialog-title" class="text-lg font-bold">
          {{ t("settings.resetConfirmTitle") }}
        </h3>
        <p class="py-4 text-sm text-base-content/70">
          {{ resetConfirmMessage }}
        </p>
        <div class="modal-action">
          <button class="btn btn-sm" @click="closeDialog">
            {{ t("common.cancel") }}
          </button>
          <button class="btn btn-sm btn-error" @click="confirmReset">
            {{ t("settings.resetConfirm") }}
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button :aria-label="t('common.close')"></button>
      </form>
    </dialog>
  </div>
</template>
<script setup lang="ts">
import Icon from "@/components/Icon/Icon.vue";
import {
  navItems,
  groupOrder,
  groupLabels,
  settingKeyForRoute,
  resetScopeForRoute,
  SETTING_SECTION_LABEL_KEYS,
} from "./constants";
import type { SettingsGroup } from "./constants";
import {
  searchSettings,
  settingsEntryDescription,
  settingsEntryLabel,
} from "./searchIndex";
import type { SearchTranslator, SettingsSearchEntry } from "./searchIndex";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter, RouterLink } from "vue-router";
import { useSettingsStore } from "@/stores/settings";
import { useThemeStore } from "@/stores/theme";
import { useWaterfallPianoStore } from "@/views/WaterfallPiano/stores/WaterfallPiano";
import { ref, computed, watch, nextTick, onBeforeUnmount } from "vue";
const route = useRoute();
const router = useRouter();
const { t, te } = useI18n();
const settingsStore = useSettingsStore();
const themeStore = useThemeStore();
const WaterfallPianoStore = useWaterfallPianoStore();
const resetDialog = ref<HTMLDialogElement>();
const contentRef = ref<HTMLElement | null>(null);
const resetTarget = ref<"current" | "all">("current");
const searchQuery = ref("");
const trimmedQuery = computed(() => searchQuery.value.trim());
const hasSearch = computed(() => trimmedQuery.value.length > 0);
const searchTranslator: SearchTranslator = {
  t: (key: string) => t(key),
  te: (key: string) => te(key),
};
const searchResults = computed(() =>
  searchSettings(trimmedQuery.value, searchTranslator),
);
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
function clearSearch() {
  searchQuery.value = "";
}
function openSearchResult(entry: SettingsSearchEntry) {
  searchQuery.value = "";
  let targetPath = entry.pageTo;
  if (targetPath === "/settings/chords" && entry.fieldKey) {
    const firstModuleId = settingsStore.settings.chordDisplay[0]?.id;
    if (firstModuleId) {
      targetPath = `/settings/chords/${encodeURIComponent(firstModuleId)}`;
    }
  }
  if (entry.fieldKey) {
    void router.push({ path: targetPath, query: { field: entry.fieldKey } });
    void focusField(entry.fieldKey);
  } else {
    void router.push(targetPath);
  }
}
let highlightTimer: ReturnType<typeof setTimeout> | null = null;
let highlightedElement: HTMLElement | null = null;
function clearHighlight() {
  if (highlightTimer) {
    clearTimeout(highlightTimer);
    highlightTimer = null;
  }
  highlightedElement?.classList.remove("settings-field-highlight");
  highlightedElement = null;
}
async function focusField(fieldKey: string): Promise<void> {
  await nextTick();
  const container = contentRef.value;
  if (!container) return;
  const target = Array.from(
    container.querySelectorAll<HTMLElement>("[data-setting-field]"),
  ).find((el) => el.dataset.settingField === fieldKey);
  if (!target) return;
  const collapse = target.closest(".collapse");
  if (collapse && !collapse.classList.contains("collapse-open")) {
    collapse.querySelector<HTMLElement>(".collapse-title")?.click();
    await nextTick();
  }
  clearHighlight();
  target.classList.add("settings-field-highlight");
  highlightedElement = target;
  target.scrollIntoView?.({ block: "center", behavior: "smooth" });
  highlightTimer = setTimeout(() => {
    clearHighlight();
  }, 2400);
}
watch(
  () => route.query.field,
  (field) => {
    if (typeof field === "string" && field) void focusField(field);
  },
  { immediate: true },
);
onBeforeUnmount(clearHighlight);
const currentSettingKey = computed(() => settingKeyForRoute(route.path));
const currentResetScope = computed(() => resetScopeForRoute(route.path));
const currentSectionLabel = computed(() => {
  const key = currentSettingKey.value;
  if (!key) return t("settings.title");
  const labelKey = SETTING_SECTION_LABEL_KEYS[key];
  return labelKey ? t(labelKey) : key;
});
const resetCurrentLabel = computed(() =>
  currentResetScope.value
    ? t("settings.resetCurrentScope", { section: currentSectionLabel.value })
    : t("settings.resetCurrent"),
);
function getItemsForGroup(group: SettingsGroup) {
  return navItems.filter((item) => item.group === group);
}
const resetConfirmMessage = computed(() => {
  if (resetTarget.value === "all") {
    return t("settings.resetAllConfirmMessage");
  }
  return t("settings.resetCurrentConfirmMessage", {
    section: currentSectionLabel.value,
  });
});
function handleResetCurrent() {
  if (!currentResetScope.value) return;
  resetTarget.value = "current";
  resetDialog.value?.showModal();
}
function handleResetAll() {
  resetTarget.value = "all";
  resetDialog.value?.showModal();
}
function closeDialog() {
  resetDialog.value?.close();
}
function confirmReset() {
  if (resetTarget.value === "all") {
    settingsStore.resetSettings();
    WaterfallPianoStore.resetSettings();
    themeStore.setTheme("light");
  } else {
    const scope = currentResetScope.value;
    if (scope?.kind === "waterfall") {
      WaterfallPianoStore.resetSettings();
    } else if (scope?.kind === "settings") {
      settingsStore.resetSetting(scope.key);
    }
  }
  closeDialog();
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
</script>
<style scoped>
:deep(.settings-field-highlight) {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
  border-radius: 0.75rem;
  background-color: color-mix(in oklab, var(--color-primary) 10%, transparent);
  transition:
    outline-color 0.2s ease,
    background-color 0.2s ease;
}
</style>
