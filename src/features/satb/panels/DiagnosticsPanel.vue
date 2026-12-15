<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { RULE_CATALOG_BY_ID } from "@/domain/satb/harmony/catalog";
import { summarizeSkips } from "@/domain/satb/harmony/runtime/run";
import type { RuleRunResult } from "@/domain/satb/harmony/types";

const props = defineProps<{ result: RuleRunResult; catalogSize: number }>();
const { t } = useI18n();

const counts = computed(() => summarizeSkips(props.result.skips));
const skipRows = computed(() =>
  props.result.skips.map((skip) => {
    const entry = RULE_CATALOG_BY_ID.get(skip.ruleId);
    return {
      ...skip,
      labelKey: entry?.labelKey ?? skip.ruleId,
    };
  }),
);
</script>

<template>
  <div class="flex h-full flex-col text-xs">
    <div class="flex items-baseline gap-2 border-b border-base-300 pb-2">
      <span class="font-medium">{{ t("satb.panel.diagnostics") }}</span>
      <span class="opacity-60">
        {{
          t("satb.panel.summary", {
            found: result.diagnostics.length,
            total: catalogSize,
          })
        }}
      </span>
      <span class="ml-auto opacity-50">rev {{ result.revision }}</span>
    </div>

    <p v-if="result.diagnostics.length === 0" class="py-3 opacity-60">
      {{ t("satb.panel.noDiagnostics") }}
    </p>
    <ul v-else class="min-h-0 flex-1 overflow-auto py-2">
      <li
        v-for="diagnostic in result.diagnostics"
        :key="diagnostic.id"
        class="py-1"
      >
        {{ diagnostic.messageKey }}
      </li>
    </ul>

    <details class="mt-2 rounded border border-base-300 p-2">
      <summary class="cursor-pointer">
        {{ t("satb.panel.debugTitle", { count: result.skips.length }) }}
      </summary>
      <ul class="mt-2 max-h-64 overflow-auto">
        <li
          v-for="row in skipRows"
          :key="row.ruleId"
          class="flex items-center gap-2 border-b border-base-300/50 py-1"
        >
          <span class="w-10 font-mono opacity-60">{{ row.catalogNumber }}</span>
          <span class="flex-1 truncate">{{ t(row.labelKey) }}</span>
          <span class="badge badge-ghost badge-xs">
            {{ t(`satb.panel.reason.${row.reason}`) }}
          </span>
        </li>
      </ul>
      <p class="mt-2 opacity-50">
        {{
          t("satb.panel.skipSummary", {
            notPorted: counts["not-ported"],
            disabled: counts.disabled,
          })
        }}
      </p>
    </details>
  </div>
</template>
