<template>
  <div
    class="relative z-sticky flex items-center h-10 min-h-10 px-2 gap-1 bg-base-200/70 backdrop-blur-xl border-b border-base-content/10 select-none"
    :class="{ 'ps-0': isMac }"
  >
    <div
      v-if="isMac"
      style="-webkit-app-region: drag"
      class="w-[78px] shrink-0"
    ></div>
    <!-- macOS 风格菜单组：App / 视图 / 页内菜单。页内菜单由路由页面经
         useMenubarStore().setPageMenu 注册，非空才显示。手动 v-show +
         absolute 面板（同 ChordDictionaryToolbar），不用 daisyUI dropdown。 -->
    <div class="shrink-0 flex items-center" style="-webkit-app-region: no-drag">
      <div class="relative">
        <button
          type="button"
          class="btn btn-ghost btn-sm h-7 min-h-7 px-2 font-semibold"
          :class="{ 'bg-base-200': openMenu === 'app' }"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'app'"
          @click.stop="toggleMenu('app')"
          @mouseenter="hoverMenu('app')"
        >
          {{ $t("menubar.appName") }}
        </button>
        <div
          v-show="openMenu === 'app'"
          class="absolute top-full left-0 z-dropdown mt-1 card bg-base-100 shadow-md min-w-[180px]"
          @click.stop
        >
          <ul class="menu p-1 w-full">
            <li class="disabled">
              <a aria-disabled="true">{{ $t("menubar.about") }}</a>
            </li>
            <li class="pointer-events-none">
              <hr class="my-1 border-base-content/10" />
            </li>
            <li>
              <a
                tabindex="0"
                @click="goSettings"
                @keydown.enter.prevent="goSettings"
                @keydown.space.prevent="goSettings"
                >{{ $t("menubar.settings") }}</a
              >
            </li>
          </ul>
        </div>
      </div>
      <div class="relative">
        <button
          type="button"
          class="btn btn-ghost btn-sm h-7 min-h-7 px-2"
          :class="{ 'bg-base-200': openMenu === 'views' }"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'views'"
          @click.stop="toggleMenu('views')"
          @mouseenter="hoverMenu('views')"
        >
          {{ $t("menubar.views") }}
        </button>
        <div
          v-show="openMenu === 'views'"
          class="absolute top-full left-0 z-dropdown mt-1 card bg-base-100 shadow-md min-w-[180px]"
          @click.stop
        >
          <ul class="menu p-1 w-full">
            <li v-for="item in navItems" :key="item.path">
              <a
                tabindex="0"
                :class="{ 'bg-base-200': isActive(item.path) }"
                @click="goNav(item)"
                @keydown.enter.prevent="goNav(item)"
                @keydown.space.prevent="goNav(item)"
              >
                <Icon :name="item.icon" :size="16" class="shrink-0" />
                <span class="flex-1 whitespace-nowrap">{{
                  $t(item.label)
                }}</span>
                <Icon
                  v-if="isActive(item.path)"
                  name="check"
                  :size="14"
                  class="shrink-0"
                />
              </a>
            </li>
          </ul>
        </div>
      </div>
      <div v-if="menubar.items.length > 0" class="relative">
        <button
          type="button"
          class="btn btn-ghost btn-sm h-7 min-h-7 px-2"
          :class="{ 'bg-base-200': openMenu === 'page' }"
          aria-haspopup="menu"
          :aria-expanded="openMenu === 'page'"
          @click.stop="toggleMenu('page')"
          @mouseenter="hoverMenu('page')"
        >
          {{ menubar.pageTitle }}
        </button>
        <div
          v-show="openMenu === 'page'"
          class="absolute top-full left-0 z-dropdown mt-1 card bg-base-100 shadow-md min-w-[180px]"
          @click.stop
        >
          <ul class="menu p-1 w-full">
            <template v-for="(item, i) in menubar.items" :key="i">
              <li v-if="item.divider" class="pointer-events-none">
                <hr class="my-1 border-base-content/10" />
              </li>
              <li v-else :class="{ disabled: item.disabled }">
                <a
                  :aria-disabled="item.disabled || undefined"
                  tabindex="0"
                  @click="runItem(item)"
                  @keydown.enter.prevent="runItem(item)"
                  @keydown.space.prevent="runItem(item)"
                >
                  <Icon
                    v-if="item.icon"
                    :name="item.icon"
                    :size="16"
                    class="shrink-0"
                  />
                  <span class="flex-1 whitespace-nowrap">{{ item.label }}</span>
                  <Icon
                    v-if="item.checked"
                    name="check"
                    :size="14"
                    class="shrink-0"
                  />
                </a>
              </li>
            </template>
          </ul>
        </div>
      </div>
    </div>
    <!-- 弹性占位：Tauri 中为拖拽区（双击最大化）；浏览器中仅占位把右侧控件推到最右。
         面包屑内嵌其中；页面级插拔区（ADR 0024）内嵌其中并居中——路由页面经
         <Teleport defer> 注入导航栏控件（如瀑布流钢琴的播放传输条），注入内容
         过宽时随 min-w-0 收缩，绝不挤压面包屑与右侧控件簇。 -->
    <div
      class="flex-1 min-w-0 self-stretch flex items-center justify-center gap-2"
      :style="inTauri ? '-webkit-app-region: drag' : undefined"
      @dblclick="handleDragAreaDblClick"
    >
      <div
        class="flex items-center min-w-0"
        style="-webkit-app-region: no-drag"
      >
        <AppBreadcrumb />
      </div>
      <div
        id="app-navbar-page-zone"
        class="flex items-center gap-2 min-w-0 max-w-full"
        style="-webkit-app-region: no-drag"
      ></div>
    </div>

    <div
      class="hidden items-center justify-center w-6 h-6 shrink-0 sm:flex"
      style="-webkit-app-region: no-drag"
      :title="latencyTooltip"
      role="status"
      :aria-label="latencyAriaLabel"
    >
      <StateDot :status="latencyStatus" :aria-label="latencyAriaLabel" />
    </div>
    <!-- 常驻音源状态标签：采样/VST/无音源，错误变红；点击前往 VST 页
         （原 VST 错误红点已并入此标签） -->
    <ToneSourceIndicator v-if="inTauri" />
    <div
      class="flex items-center gap-0.5 shrink-0"
      style="-webkit-app-region: no-drag"
    >
      <RouterLink
        to="/settings"
        class="btn btn-ghost btn-square btn-sm"
        style="-webkit-app-region: no-drag"
        :title="$t('settings.title')"
        :aria-label="$t('settings.title')"
      >
        <Icon name="settings" :size="20" aria-hidden="true" />
      </RouterLink>
      <ThemeSwitcher />

      <div
        class="hidden shrink-0 items-center md:flex"
        style="-webkit-app-region: no-drag"
      >
        <QuickChangeKeyToolbar />
      </div>
      <!-- 桌面窗口控制；移动端应用全屏，无窗口概念 -->
      <div
        v-if="!isMac && inTauri && !isMobilePlatform()"
        class="flex items-center ml-1"
        style="-webkit-app-region: no-drag"
      >
        <button
          class="btn btn-ghost btn-square btn-sm"
          style="-webkit-app-region: no-drag"
          @click="handleMinimize"
          :title="$t('layout.minimize')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <line
              x1="1"
              y1="6"
              x2="11"
              y2="6"
              stroke="currentColor"
              stroke-width="1"
              stroke-linecap="round"
            />
          </svg>
        </button>
        <button
          class="btn btn-ghost btn-square btn-sm"
          style="-webkit-app-region: no-drag"
          @click="handleMaximize"
          :title="isMaximized ? $t('layout.unmaximize') : $t('layout.maximize')"
        >
          <svg v-if="!isMaximized" width="12" height="12" viewBox="0 0 12 12">
            <rect
              x="1.5"
              y="1.5"
              width="9"
              height="9"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
            />
          </svg>
          <svg v-else width="12" height="12" viewBox="0 0 12 12">
            <rect
              x="3.5"
              y="3.5"
              width="7"
              height="7"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
            />
            <path
              d="M1.5 4.5V1.5h3"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
            />
            <path
              d="M1.5 11.5V8.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
            />
            <path
              d="M8.5 1.5h1.5v1.5"
              fill="none"
              stroke="currentColor"
              stroke-width="1"
            />
          </svg>
        </button>
        <button
          class="btn btn-ghost btn-square btn-sm hover:bg-error hover:text-error-content"
          style="-webkit-app-region: no-drag"
          @click="handleClose"
          :title="$t('common.close')"
        >
          <svg width="12" height="12" viewBox="0 0 12 12">
            <line
              x1="2"
              y1="2"
              x2="10"
              y2="10"
              stroke="currentColor"
              stroke-width="1"
              stroke-linecap="round"
            />
            <line
              x1="10"
              y1="2"
              x2="2"
              y2="10"
              stroke="currentColor"
              stroke-width="1"
              stroke-linecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  </div>
</template>
<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed } from "vue";
import { useI18n } from "vue-i18n";
import type { IconName } from "@/components/Icon/types";
import { useRoute, useRouter, RouterLink } from "vue-router";
import AppBreadcrumb from "./AppBreadcrumb.vue";
import ThemeSwitcher from "@/components/ThemeSwitcher.vue";
import Icon from "@/components/Icon/Icon.vue";
import StateDot from "@/components/common/StateDot.vue";
import { createLogger } from "@/utils/logger";
import QuickChangeKeyToolbar from "./QuickChangeKeyToolbar.vue";
import ToneSourceIndicator from "./components/ToneSourceIndicator.vue";
import { useMidiLatency } from "@/composables/useMidiLatency";
import { isTauri } from "@/utils/tauri";
import { isMobilePlatform } from "@/utils/platform";
import { useMenubarStore, type MenubarItem } from "@/stores/menubar";
const logger = createLogger("AppNavbar");
const inTauri = isTauri();
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const menubar = useMenubarStore();
const isMaximized = ref(false);
const isMac = ref(false);
const { currentLatency } = useMidiLatency();
const latencyStatus = computed<"success" | "warning" | "error">(() => {
  if (currentLatency.value < 10) return "success";
  if (currentLatency.value < 30) return "warning";
  return "error";
});
const latencyTooltip = computed(() =>
  t("layout.latencyTooltip", { ms: currentLatency.value.toFixed(2) }),
);
const latencyAriaLabel = computed(() =>
  t("layout.latencyAriaLabel", { ms: currentLatency.value.toFixed(2) }),
);
const navItems: { path: string; label: string; icon: IconName }[] = [
  { path: "/home", label: "nav.home", icon: "home" },
  { path: "/chord-dictionary", label: "nav.chordDictionary", icon: "book" },
  { path: "/chord-quiz", label: "nav.chordQuiz", icon: "quiz" },
  { path: "/tuner", label: "nav.tuner", icon: "tuner" },
  { path: "/score-scroll", label: "nav.scoreScroll", icon: "file-music" },
  {
    path: "/circle-of-fifths",
    label: "nav.circleOfFifths",
    icon: "circle-of-fifths",
  },
  { path: "/metronome", label: "nav.metronome", icon: "metronome" },
  // VST 宿主为桌面专属功能，移动端不展示入口
  ...(isMobilePlatform()
    ? []
    : [{ path: "/vst", label: "nav.vst", icon: "plugin" as const }]),
  { path: "/scale-explorer", label: "nav.scaleExplorer", icon: "music" },
  { path: "/abc-notation", label: "nav.abcNotation", icon: "file-music" },
];
const isActive = (path: string) => {
  if (path === "/home") {
    return route.path === "/home" || route.path === "/";
  }
  return route.path.startsWith(path);
};
type MenuId = "app" | "views" | "page";
const openMenu = ref<MenuId | null>(null);
const clickOpened = ref(false);
const toggleMenu = (id: MenuId) => {
  if (openMenu.value === id && clickOpened.value) {
    closeMenus();
    return;
  }
  openMenu.value = id;
  clickOpened.value = true;
};
const hoverMenu = (id: MenuId) => {
  if (openMenu.value && openMenu.value !== id) {
    openMenu.value = id;
    clickOpened.value = false;
  }
};
const closeMenus = () => {
  openMenu.value = null;
  clickOpened.value = false;
};
const runItem = (item: MenubarItem) => {
  if (item.disabled) return;
  closeMenus();
  item.action();
};
const goNav = (item: { path: string }) => {
  closeMenus();
  router.push(item.path);
};
const goSettings = () => {
  closeMenus();
  router.push("/settings");
};
const onDocumentClick = () => closeMenus();
const onKeydown = (e: KeyboardEvent) => {
  if (e.key === "Escape") closeMenus();
};
const handleMinimize = async () => {
  try {
    await window.tauriAPI?.window.minimize();
  } catch (e) {
    logger.error("[AppNavbar] minimize failed: " + e);
  }
};
const handleMaximize = async () => {
  try {
    await window.tauriAPI?.window.maximize();
  } catch (e) {
    logger.error("[AppNavbar] maximize failed: " + e);
  }
};
const handleClose = async () => {
  try {
    await window.tauriAPI?.window.close();
  } catch (e) {
    logger.error("[AppNavbar] close failed: " + e);
  }
};
const handleDragAreaDblClick = async () => {
  try {
    await window.tauriAPI?.window.maximize();
  } catch (e) {
    logger.error("[AppNavbar] drag maximize failed: " + e);
  }
};
onMounted(async () => {
  document.addEventListener("click", onDocumentClick);
  document.addEventListener("keydown", onKeydown);
  const api = window.tauriAPI;
  if (!api) return;
  try {
    const p = await api.app.getPlatform();
    isMac.value = p === "darwin";
    const max = await api.window.isMaximized();
    isMaximized.value = max ?? false;
    api.window.onMaximizedChanged((maximized: boolean) => {
      isMaximized.value = maximized;
    });
  } catch (e) {
    logger.error("[AppNavbar] init failed: " + e);
  }
});
onUnmounted(() => {
  document.removeEventListener("click", onDocumentClick);
  document.removeEventListener("keydown", onKeydown);
});
</script>
