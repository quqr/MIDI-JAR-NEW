<template>
  <div class="flex flex-col gap-4">
    <div
      v-if="!inDesktop"
      class="text-sm text-base-content/70"
      data-testid="vst-desktop-only"
    >
      {{ t("vst.desktopOnly") }}
    </div>
    <template v-else>
      <div
        v-if="vstStore.loadError"
        class="alert alert-error items-start gap-2"
        role="alert"
      >
        <Icon name="alert-circle" :size="18" aria-hidden="true" />
        <div class="flex min-w-0 flex-col gap-0.5">
          <span class="font-medium">{{ t("vst.loadFailed") }}</span>
          <span class="break-all text-xs opacity-80">
            {{
              vstStore.loadError.path
                ? `${vstStore.loadError.path}: ${vstStore.loadError.message}`
                : vstStore.loadError.message
            }}
          </span>
        </div>
      </div>
      <VstPluginLibrary
        :plugins="vstStore.plugins"
        :selected-plugin-path="vstStore.selectedPluginPath"
        :loading-plugin-path="vstStore.loadingPluginPath"
        :is-running="vstStore.isRunning"
        :is-scanning="vstStore.isScanning"
        :scan-error="vstStore.scanError"
        :load-error="vstStore.loadError"
        @select="onSelectPlugin"
        @rescan="vstStore.scan()"
      />
      <VstScanSettings
        :skipped="vstStore.skipped"
        :custom-scan-paths="vstStore.customScanPaths"
        :is-adding-path="isAdding"
        :formatted-scanned-at="formattedScannedAt"
        @add-path="onAddScanPath"
        @remove-path="vstStore.removeScanPath($event)"
      />
    </template>
  </div>
</template>
<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { Icon } from "@/components/Icon";
import { useVstStore } from "@/stores/vst";
import { getTauriAPI, isTauri } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";
import { VstPluginLibrary, VstScanSettings } from "@/views/Vst/components";

const logger = createLogger("VstPluginWidget");
const { t } = useI18n();
const vstStore = useVstStore();
const inDesktop = isTauri();
const isAdding = ref(false);

const formattedScannedAt = computed(() =>
  vstStore.scannedAt ? new Date(vstStore.scannedAt).toLocaleString() : "",
);

async function onSelectPlugin(path: string): Promise<void> {
  try {
    await vstStore.selectPlugin(path, true);
  } catch (err) {
    logger.warn("[VstPluginWidget] load failed: %s", err);
  }
}

async function onAddScanPath(): Promise<void> {
  if (!inDesktop || isAdding.value) return;
  isAdding.value = true;
  try {
    const dir = await getTauriAPI().fileSystem.openDirectoryDialog();
    if (!dir) return;
    await vstStore.addScanPath(dir);
    await vstStore.scan();
  } catch (err) {
    logger.warn("[VstPluginWidget] addScanPath failed: %s", err);
  } finally {
    isAdding.value = false;
  }
}
</script>
