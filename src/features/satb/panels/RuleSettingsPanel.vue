<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import {
  CATALOG_SIZE,
  PORTED_RULE_COUNT,
  groupCatalog,
  matchesCatalogQuery,
} from "@/domain/satb/harmony/catalog";
import type { RuleSeverity } from "@/domain/satb/harmony/types";
import { VOICE_ORDER } from "@/domain/satb/model/ids";
import { useSatbRuleProfileStore } from "@/stores/satbRuleProfile";

const { t } = useI18n();
const store = useSatbRuleProfileStore();

const query = ref("");
const importError = ref("");

const groups = computed(() =>
  groupCatalog().map((group) => ({
    group: group.group,
    entries: group.entries.filter((entry) =>
      matchesCatalogQuery(entry, query.value, t(entry.labelKey)),
    ),
  })),
);

const visibleCount = computed(() =>
  groups.value.reduce((sum, group) => sum + group.entries.length, 0),
);

const severityOptions: RuleSeverity[] = [
  "error",
  "warning",
  "suggestion",
  "off",
];

function severityOf(ruleId: string) {
  return store.profile.builtin[ruleId]?.severity ?? "off";
}

function onExportProfile() {
  const blob = new Blob([store.exportJson()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "satb-rule-profile.json";
  anchor.click();
  URL.revokeObjectURL(url);
}

async function onImportProfile(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const text = await file.text();
  const result = store.importJson(text);
  importError.value = result.ok
    ? ""
    : t(`satb.profile.error.${result.error.reason}`);
  input.value = "";
}

function updateRange(
  voice: (typeof VOICE_ORDER)[number],
  bound: "minMidi" | "maxMidi",
  value: string,
) {
  const numeric = Number(value);
  if (!Number.isInteger(numeric)) return;
  const ranges = { ...store.profile.shared.voiceRanges };
  ranges[voice] = { ...ranges[voice], [bound]: numeric };
  store.updateShared({ voiceRanges: ranges });
}
</script>

<template>
  <div class="flex h-full flex-col text-xs">
    <div class="flex items-center gap-2 border-b border-base-300 pb-2">
      <input
        v-model="query"
        class="input input-xs flex-1"
        :placeholder="t('satb.profile.searchPlaceholder')"
      />
      <button class="btn btn-xs" @click="store.resetProfile()">
        {{ t("satb.profile.reset") }}
      </button>
    </div>

    <div class="flex items-center gap-2 py-1 opacity-70">
      <span>{{
        t("satb.profile.portedSummary", {
          ported: PORTED_RULE_COUNT,
          total: CATALOG_SIZE,
        })
      }}</span>
      <span>·</span>
      <span>{{ t("satb.profile.visible", { count: visibleCount }) }}</span>
    </div>

    <details class="rounded border border-base-300 p-2">
      <summary class="cursor-pointer">{{ t("satb.profile.shared") }}</summary>
      <label class="mt-2 flex items-center justify-between">
        <span>{{ t("satb.profile.strictTexture") }}</span>
        <input
          type="checkbox"
          class="toggle toggle-xs"
          :checked="store.profile.shared.strictFourPartTexture"
          @change="
            store.updateShared({
              strictFourPartTexture: ($event.target as HTMLInputElement)
                .checked,
            })
          "
        />
      </label>
      <div
        v-for="voice in VOICE_ORDER"
        :key="voice"
        class="mt-1 flex items-center justify-between gap-1"
      >
        <span class="w-16">{{ t(`satb.voice.${voice}`) }}</span>
        <input
          class="input input-xs w-14"
          type="number"
          min="0"
          max="127"
          :value="store.profile.shared.voiceRanges[voice].minMidi"
          @change="
            updateRange(
              voice,
              'minMidi',
              ($event.target as HTMLInputElement).value,
            )
          "
        />
        <span>–</span>
        <input
          class="input input-xs w-14"
          type="number"
          min="0"
          max="127"
          :value="store.profile.shared.voiceRanges[voice].maxMidi"
          @change="
            updateRange(
              voice,
              'maxMidi',
              ($event.target as HTMLInputElement).value,
            )
          "
        />
      </div>
    </details>

    <div class="min-h-0 flex-1 overflow-auto py-2">
      <section v-for="group in groups" :key="group.group" class="mb-2">
        <h3 v-if="group.entries.length" class="mb-1 font-medium opacity-70">
          {{ t(`satb.group.${group.group}`) }}
        </h3>
        <div
          v-for="entry in group.entries"
          :key="entry.id"
          class="flex items-center gap-2 border-b border-base-300/60 py-1"
        >
          <span class="w-10 font-mono opacity-60">{{
            entry.catalogNumber
          }}</span>
          <span class="flex-1 truncate" :title="entry.id">{{
            t(entry.labelKey)
          }}</span>
          <span
            v-if="entry.status === 'not-ported'"
            class="badge badge-ghost badge-xs"
          >
            {{ t("satb.panel.notPorted") }}
          </span>
          <select
            class="select select-xs w-24"
            :value="severityOf(entry.id)"
            :disabled="entry.status === 'not-ported'"
            :title="
              entry.status === 'not-ported'
                ? t('satb.panel.notPorted')
                : entry.id
            "
            @change="
              store.setSeverity(
                entry.id,
                ($event.target as HTMLSelectElement).value as RuleSeverity,
              )
            "
          >
            <option
              v-for="option in severityOptions"
              :key="option"
              :value="option"
            >
              {{ t(`satb.severity.${option}`) }}
            </option>
          </select>
        </div>
      </section>
      <p v-if="visibleCount === 0" class="opacity-60">
        {{ t("satb.profile.noMatch") }}
      </p>
    </div>

    <div class="flex items-center gap-2 border-t border-base-300 pt-2">
      <button class="btn btn-xs" @click="onExportProfile">
        {{ t("satb.profile.export") }}
      </button>
      <label class="btn btn-xs">
        {{ t("satb.profile.import") }}
        <input
          type="file"
          accept="application/json"
          class="hidden"
          @change="onImportProfile"
        />
      </label>
      <span v-if="importError" class="text-error">{{ importError }}</span>
    </div>
  </div>
</template>
