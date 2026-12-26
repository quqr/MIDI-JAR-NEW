<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <span class="text-xs font-medium text-base-content/70">
        {{ t("settings.midiInputSettings.deviceLabel") }}
      </span>
      <div class="flex flex-wrap items-center gap-2">
        <select
          class="select select-bordered select-sm min-w-48 flex-1"
          :aria-label="t('settings.midiInputSettings.deviceLabel')"
          :value="filter.device"
          data-testid="midi-input-device"
          @change="onDeviceChange"
        >
          <option value="all">
            {{ t("settings.midiInputSettings.allDevices") }}
          </option>
          <option v-for="name in devices" :key="name" :value="name">
            {{ name }}
          </option>
        </select>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          :disabled="refreshing"
          @click="refreshDevices"
        >
          <Icon name="refresh" :size="14" aria-hidden="true" />
          <span>{{ t("settings.midiInputSettings.refreshDevices") }}</span>
        </button>
      </div>
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-xs font-medium text-base-content/70">
        {{ t("settings.midiInputSettings.channelLabel") }}
      </span>
      <select
        class="select select-bordered select-sm w-full sm:w-48"
        :aria-label="t('settings.midiInputSettings.channelLabel')"
        :value="String(filter.channel)"
        data-testid="midi-input-channel"
        @change="onChannelChange"
      >
        <option value="all">
          {{ t("settings.midiInputSettings.allChannels") }}
        </option>
        <option v-for="n in 16" :key="n" :value="String(n)">
          {{ t("settings.midiInputSettings.channelOption", { n }) }}
        </option>
      </select>
    </div>
    <p class="text-xs leading-relaxed text-base-content/60">
      {{ t("settings.midiInputSettings.filterHint") }}
    </p>
  </div>
</template>
<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import { useMidiInputFilterStore } from "@/stores/midiInputFilter";
import { useMidiMessagesStore } from "@/stores/midiMessages";
import { useMidiRoutingStore } from "@/stores/midiRouting";
import { isTauri } from "@/utils/tauri";

const { t } = useI18n();
const filterStore = useMidiInputFilterStore();
const routingStore = useMidiRoutingStore();
const messagesStore = useMidiMessagesStore();
const refreshing = ref(false);

const filter = computed(() => filterStore.filter);

const devices = computed<string[]>(() => {
  const names = new Set<string>();
  for (const input of routingStore.inputs) names.add(input.name);
  for (const entry of messagesStore.messages) {
    if (entry.device) names.add(entry.device);
  }
  if (filter.value.device !== "all") names.add(filter.value.device);
  return [...names].sort((a, b) => a.localeCompare(b));
});

function onDeviceChange(event: Event): void {
  const value = (event.target as HTMLSelectElement | null)?.value ?? "all";
  filterStore.setDevice(value);
}
function onChannelChange(event: Event): void {
  const value = (event.target as HTMLSelectElement | null)?.value ?? "all";
  if (value === "all") {
    filterStore.setChannel("all");
    return;
  }
  const parsed = Number(value);
  filterStore.setChannel(Number.isFinite(parsed) ? parsed : "all");
}

async function refreshDevices(): Promise<void> {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    await routingStore.initialize();
  } catch {
    // 无可用 MIDI 后端时保持现有列表
  } finally {
    refreshing.value = false;
  }
}

onMounted(() => {
  if (isTauri()) void refreshDevices();
});
</script>
