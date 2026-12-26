<template>
  <div class="flex h-full w-full min-h-0 bg-base-200/10">
    <aside
      class="hidden w-60 min-h-0 flex-none flex-col border-r border-base-content/10 bg-base-200/40 md:flex"
    >
      <div class="flex flex-none items-center px-4 pb-1 pt-3">
        <span class="text-sm font-semibold text-base-content/80">
          {{ t("settings.title") }}
        </span>
      </div>
      <SettingsNavigation
        ref="desktopNavRef"
        :query="searchQuery"
        :results="searchResults"
        @update:query="searchQuery = $event"
        @select="openSearchResult"
      />
      <div class="flex-none border-t border-base-content/10 p-2">
        <button
          type="button"
          class="btn btn-ghost btn-sm w-full justify-start gap-2 text-base-content/70 hover:text-error"
          :aria-label="t('settings.resetAll')"
          @click="handleResetAll"
        >
          <Icon name="trash" :size="16" aria-hidden="true" />
          <span>{{ t("settings.resetAll") }}</span>
        </button>
      </div>
    </aside>

    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
      <header
        class="flex flex-none items-center gap-2 border-b border-base-content/10 bg-base-100/80 px-3 py-2 backdrop-blur md:items-start md:gap-4 md:px-6 md:py-4"
      >
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square md:hidden"
          :aria-label="t('settings.backToSettings')"
          :title="t('settings.backToSettings')"
          @click="openMobileNav"
        >
          <Icon name="arrow-left" :size="18" aria-hidden="true" />
        </button>
        <div class="min-w-0 flex-1">
          <h1
            class="truncate text-base font-semibold md:text-xl md:whitespace-normal"
          >
            {{ currentSectionLabel }}
          </h1>
          <p
            v-if="currentPageDescription"
            class="mt-0.5 hidden text-xs text-base-content/60 md:block md:text-sm"
          >
            {{ currentPageDescription }}
          </p>
        </div>
        <button
          type="button"
          class="btn btn-sm btn-ghost hidden shrink-0 gap-1 text-base-content/70 hover:text-error md:inline-flex"
          :aria-label="resetCurrentLabel"
          :disabled="!canResetCurrent"
          :title="
            !canResetCurrent
              ? t('settings.resetNotAvailable')
              : resetCurrentLabel
          "
          @click="handleResetCurrent"
        >
          <Icon name="reset" :size="16" aria-hidden="true" />
          <span class="hidden sm:inline">{{ resetCurrentLabel }}</span>
        </button>
        <div class="relative md:hidden">
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-square"
            :aria-label="t('settings.moreActions')"
            :aria-expanded="mobileMenuOpen"
            aria-haspopup="menu"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <span aria-hidden="true" class="text-lg leading-none">⋯</span>
          </button>
          <template v-if="mobileMenuOpen">
            <button
              type="button"
              class="fixed inset-0 z-40 cursor-default"
              tabindex="-1"
              :aria-label="t('common.closeMenu')"
              @click="mobileMenuOpen = false"
            ></button>
            <div
              class="absolute right-0 top-full z-50 mt-1 w-56 rounded-xl border border-base-content/10 bg-base-100 p-1 shadow-lg"
              role="menu"
            >
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-base-content/80 hover:bg-base-200 disabled:opacity-40"
                :disabled="!canResetCurrent"
                @click="handleResetCurrent"
              >
                <Icon name="reset" :size="16" aria-hidden="true" />
                <span>{{
                  canResetCurrent
                    ? resetCurrentLabel
                    : t("settings.resetCurrent")
                }}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-error hover:bg-error/10"
                @click="handleResetAll"
              >
                <Icon name="trash" :size="16" aria-hidden="true" />
                <span>{{ t("settings.resetAll") }}</span>
              </button>
            </div>
          </template>
        </div>
      </header>

      <div ref="contentRef" class="min-h-0 flex-1 overflow-y-auto">
        <RouterView />
      </div>
    </div>

    <div
      v-if="mobileNavOpen"
      class="fixed inset-0 z-[60] flex flex-col bg-base-100 md:hidden"
      role="dialog"
      aria-modal="true"
      :aria-label="t('settings.navigation')"
    >
      <div
        class="flex flex-none items-center gap-2 border-b border-base-content/10 px-3 py-2"
      >
        <span class="min-w-0 flex-1 truncate text-sm font-semibold">
          {{ t("settings.title") }}
        </span>
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square"
          :aria-label="t('common.close')"
          @click="closeMobileNav"
        >
          <Icon name="x" :size="18" aria-hidden="true" />
        </button>
      </div>
      <SettingsNavigation
        ref="mobileNavRef"
        :query="searchQuery"
        :results="searchResults"
        @update:query="searchQuery = $event"
        @select="openSearchResult"
        @navigate="onNavNavigate"
      />
      <div class="flex-none border-t border-base-content/10 p-2">
        <button
          type="button"
          class="btn btn-ghost btn-sm w-full justify-start gap-2 text-base-content/70 hover:text-error"
          :aria-label="t('settings.resetAll')"
          @click="handleResetAll"
        >
          <Icon name="trash" :size="16" aria-hidden="true" />
          <span>{{ t("settings.resetAll") }}</span>
        </button>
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
        <p class="py-3 text-sm text-base-content/70">
          {{ resetConfirmMessage }}
        </p>
        <p
          v-if="resetTarget === 'all'"
          class="rounded-lg bg-base-200/60 p-3 text-xs leading-relaxed text-base-content/70"
        >
          {{ t("settings.resetAllConfirmNote") }}
        </p>
        <div class="modal-action">
          <button type="button" class="btn btn-sm" @click="closeDialog">
            {{ t("common.cancel") }}
          </button>
          <button
            type="button"
            class="btn btn-sm btn-error"
            @click="confirmReset"
          >
            {{ t("settings.resetConfirm") }}
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button :aria-label="t('common.close')" @click="closeDialog"></button>
      </form>
    </dialog>
  </div>
</template>
<script setup lang="ts">
import Icon from "@/components/Icon/Icon.vue";
import { matchSettingsPage, resetDomainsForRoute } from "@/settings/registry";
import { resetAllSettings, resetSettingsDomains } from "@/settings/service";
import {
  searchSettings,
  type SearchTranslator,
  type SettingsSearchEntry,
} from "./searchIndex";
import SettingsNavigation from "./components/SettingsNavigation.vue";
import { useI18n } from "vue-i18n";
import { RouterView, useRoute, useRouter } from "vue-router";
import { useSettingsStore } from "@/stores/settings";
import { showToast } from "@/composables/useToast";
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
} from "vue";

const route = useRoute();
const router = useRouter();
const { t, te } = useI18n();
const settingsStore = useSettingsStore();
const resetDialog = ref<HTMLDialogElement>();
const contentRef = ref<HTMLElement | null>(null);
const desktopNavRef = ref<InstanceType<typeof SettingsNavigation> | null>(null);
const mobileNavRef = ref<InstanceType<typeof SettingsNavigation> | null>(null);
const resetTarget = ref<"current" | "all">("current");
const searchQuery = ref("");
const mobileNavOpen = ref(false);
const mobileMenuOpen = ref(false);

const trimmedQuery = computed(() => searchQuery.value.trim());
const searchTranslator: SearchTranslator = {
  t: (key: string) => t(key),
  te: (key: string) => te(key),
};
const searchResults = computed(() =>
  searchSettings(trimmedQuery.value, searchTranslator),
);

const currentPage = computed(() => matchSettingsPage(route.path));
const currentSectionLabel = computed(() =>
  currentPage.value ? t(currentPage.value.labelKey) : t("settings.title"),
);
const currentPageDescription = computed(() => {
  const key = currentPage.value?.descriptionKey;
  return key && te(key) ? t(key) : "";
});
const canResetCurrent = computed(
  () => resetDomainsForRoute(route.path).length > 0,
);
const resetCurrentLabel = computed(() =>
  canResetCurrent.value
    ? t("settings.resetCurrentScope", { section: currentSectionLabel.value })
    : t("settings.resetCurrent"),
);

function openSearchResult(entry: SettingsSearchEntry) {
  searchQuery.value = "";
  mobileNavOpen.value = false;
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
watch(
  () => route.path,
  () => {
    mobileNavOpen.value = false;
    mobileMenuOpen.value = false;
  },
);

const resetConfirmMessage = computed(() => {
  if (resetTarget.value === "all") {
    return t("settings.resetAllConfirmMessage");
  }
  return t("settings.resetCurrentConfirmMessage", {
    section: currentSectionLabel.value,
  });
});

function handleResetCurrent() {
  if (!canResetCurrent.value) return;
  mobileMenuOpen.value = false;
  resetTarget.value = "current";
  resetDialog.value?.showModal();
}
function handleResetAll() {
  mobileMenuOpen.value = false;
  resetTarget.value = "all";
  resetDialog.value?.showModal();
}
function closeDialog() {
  resetDialog.value?.close();
}
function confirmReset() {
  if (resetTarget.value === "all") {
    resetAllSettings();
    showToast(t("settings.resetAllDone"), { type: "success" });
  } else {
    const domains = resetDomainsForRoute(route.path);
    if (domains.length > 0) {
      resetSettingsDomains(domains);
      showToast(
        t("settings.resetPageDone", { section: currentSectionLabel.value }),
        { type: "success" },
      );
    }
  }
  closeDialog();
}

function openMobileNav() {
  mobileMenuOpen.value = false;
  mobileNavOpen.value = true;
  void nextTick(() => mobileNavRef.value?.focusSearch());
}
function closeMobileNav() {
  mobileNavOpen.value = false;
}
function onNavNavigate() {
  mobileNavOpen.value = false;
}

function isCompactViewport(): boolean {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    return !window.matchMedia("(min-width: 768px)").matches;
  }
  return false;
}
function openSearch() {
  if (isCompactViewport()) {
    openMobileNav();
    return;
  }
  desktopNavRef.value?.focusSearch();
}
function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openSearch();
    return;
  }
  if (event.key === "Escape" && mobileMenuOpen.value) {
    mobileMenuOpen.value = false;
  }
}
onMounted(() => {
  window.addEventListener("keydown", handleGlobalKeydown);
});
onBeforeUnmount(() => {
  window.removeEventListener("keydown", handleGlobalKeydown);
  clearHighlight();
});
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
