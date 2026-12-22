<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import { Icon } from "@/components/Icon";
import { SettingsCollapse } from "@/components/Settings";
defineProps<{
  open: boolean;
  searchQuery?: string;
}>();
const emit = defineEmits<{
  (e: "update:open", value: boolean): void;
}>();
const { t } = useI18n();
const isClearing = ref(false);
const localStorageSize = ref(0);
const cacheStorageSize = ref(0);
const PRESERVED_LOCAL_STORAGE_KEYS = [
  "midi-jar-settings",
  "midi-jar-theme",
] as const;
const PROJECT_CACHE_MARKER = "midi-jar";
let refreshTimer: ReturnType<typeof setInterval> | null = null;
function isPreservedKey(key: string): boolean {
  return PRESERVED_LOCAL_STORAGE_KEYS.some((preserved) => preserved === key);
}
function isProjectCache(name: string): boolean {
  return name.includes(PROJECT_CACHE_MARKER);
}
function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function getLocalStorageSize(): number {
  let total = 0;
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && !isPreservedKey(key)) {
      const value = localStorage.getItem(key);
      if (value) {
        total += key.length + value.length;
      }
    }
  }
  return total * 2;
}
async function getCacheStorageSize(): Promise<number> {
  try {
    let totalSize = 0;
    const cacheNames = (await caches.keys()).filter(isProjectCache);
    for (const name of cacheNames) {
      const cache = await caches.open(name);
      const requests = await cache.keys();
      for (const req of requests) {
        const response = await cache.match(req);
        if (response) {
          const blob = await response.blob();
          totalSize += blob.size;
        }
      }
    }
    return totalSize;
  } catch {
    // 浏览器不支持 CacheStorage 或读取失败时按 0 展示
    return 0;
  }
}
async function clearAllCaches(): Promise<void> {
  try {
    const preserved: Record<string, string> = {};
    for (const key of PRESERVED_LOCAL_STORAGE_KEYS) {
      const value = localStorage.getItem(key);
      if (value) {
        preserved[key] = value;
      }
    }
    localStorage.clear();
    for (const [key, value] of Object.entries(preserved)) {
      localStorage.setItem(key, value);
    }
  } catch {
    // 存储不可用时忽略清理失败，下面继续尝试清理 CacheStorage
  }
  try {
    const cacheNames = await caches.keys();
    for (const name of cacheNames) {
      if (isProjectCache(name)) {
        await caches.delete(name);
      }
    }
  } catch {
    // CacheStorage 不可用时忽略
  }
}
async function refreshSizes() {
  localStorageSize.value = getLocalStorageSize();
  cacheStorageSize.value = await getCacheStorageSize();
}
async function handleClearAllCaches() {
  isClearing.value = true;
  try {
    await clearAllCaches();
    await refreshSizes();
  } finally {
    isClearing.value = false;
  }
}
onMounted(() => {
  refreshSizes();
  refreshTimer = setInterval(refreshSizes, 5000);
});
onUnmounted(() => {
  if (refreshTimer) {
    clearInterval(refreshTimer);
  }
});
</script>
<template>
  <SettingsCollapse
    :open="open"
    :title="t('advancedDebug.cache.title')"
    @update:open="emit('update:open', $event)"
  >
    <div class="space-y-4">
      <div class="flex items-center justify-between">
        <span class="text-sm">{{ t("advancedDebug.cache.localStorage") }}</span>
        <span class="badge badge-neutral">{{
          formatBytes(localStorageSize)
        }}</span>
      </div>

      <div class="flex items-center justify-between">
        <span class="text-sm">{{ t("advancedDebug.cache.cacheStorage") }}</span>
        <span class="badge badge-neutral">{{
          formatBytes(cacheStorageSize)
        }}</span>
      </div>

      <div
        class="flex items-center justify-between pt-2 border-t border-base-300"
      >
        <span class="text-sm font-semibold">{{
          t("advancedDebug.cache.total")
        }}</span>
        <span class="badge badge-primary">{{
          formatBytes(localStorageSize + cacheStorageSize)
        }}</span>
      </div>

      <button
        class="btn btn-error btn-sm w-full"
        :disabled="isClearing"
        @click="handleClearAllCaches"
      >
        <Icon
          :name="isClearing ? 'loading' : 'trash'"
          :size="16"
          :class="{ 'animate-spin': isClearing }"
        />
        <span>{{ t("advancedDebug.cache.clearAll") }}</span>
      </button>

      <p class="text-xs text-base-content/70">
        {{ t("advancedDebug.cache.note") }}
      </p>
    </div>
  </SettingsCollapse>
</template>
