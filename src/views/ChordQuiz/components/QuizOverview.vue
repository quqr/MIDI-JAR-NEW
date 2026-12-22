<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import ChordName from "@/components/ChordName/ChordName.vue";
import type { GraduationResult } from "@/types";
import { GRADUATION_PASS, GRADUATION_PER_DRILL } from "@/types";
import { getCatalogEntry } from "@/utils/chordQuiz/catalog";
import type { MasterySummary, WeakConcept } from "@/utils/chordQuiz/progress";

const props = defineProps<{
  mastery: MasterySummary;
  weakest: WeakConcept[];
  graduation: GraduationResult | null;
  /** 是否已有进度记录 */
  hasProgress: boolean;
  disabled?: boolean;
}>();

const emit = defineEmits<{
  startGraduation: [];
}>();

const DRILLS = ["notes", "omit", "avoid"] as const;

const graduationRows = computed(() => {
  const g = props.graduation;
  if (!g) return [];
  return DRILLS.map((drill) => ({
    drill,
    score: g[drill],
    passed: g[drill] >= GRADUATION_PASS,
  }));
});

const graduated = computed(
  () => !!props.graduation && graduationRows.value.every((row) => row.passed),
);

const { t } = useI18n();
function typeLabel(chordType: string): string {
  const entry = getCatalogEntry(chordType);
  return entry ? t(`quiz.catalog.${entry.nameKey}`) : chordType;
}
</script>

<template>
  <section
    class="bg-base-200/40 rounded-2xl border border-base-content/5 p-4 sm:p-5 space-y-4"
  >
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-semibold">{{ $t("quiz.overview.title") }}</h2>
        <p class="text-[11px] text-base-content/50 mt-0.5">
          {{ $t("quiz.overview.hint") }}
        </p>
      </div>
      <button
        type="button"
        class="btn btn-outline btn-sm rounded-full"
        :disabled="disabled"
        @click="emit('startGraduation')"
      >
        {{ $t("quiz.graduation.start") }}
      </button>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <div
        v-for="drill in DRILLS"
        :key="drill"
        class="rounded-xl bg-base-100/70 border border-base-content/5 px-3 py-2 space-y-1.5"
      >
        <div class="flex items-center justify-between text-xs">
          <span class="text-base-content/70">
            {{ $t(`quiz.type.${drill}`) }}
          </span>
          <span class="tabular-nums text-base-content/55">
            {{ mastery[drill].mastered }} / {{ mastery[drill].total }}
          </span>
        </div>
        <progress
          class="progress progress-primary w-full h-1.5"
          :value="mastery[drill].comfortable"
          :max="mastery[drill].total"
        ></progress>
        <p class="text-[11px] text-base-content/50 tabular-nums">
          {{
            $t("quiz.overview.comfortable", {
              count: mastery[drill].comfortable,
            })
          }}
        </p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
      <span
        class="badge badge-sm"
        :class="
          graduated
            ? 'badge-soft bg-success/15 border-success/30 text-success'
            : 'badge-ghost'
        "
      >
        {{
          graduated
            ? $t("quiz.overview.graduated")
            : graduation
              ? $t("quiz.overview.notYet")
              : $t("quiz.overview.never")
        }}
      </span>
      <template v-if="graduationRows.length">
        <span
          v-for="row in graduationRows"
          :key="row.drill"
          class="inline-flex items-center gap-1 font-mono tabular-nums"
          :class="row.passed ? 'text-success' : 'text-error'"
        >
          {{ $t(`quiz.type.${row.drill}`) }} {{ row.score }}/{{
            GRADUATION_PER_DRILL
          }}
        </span>
        <span class="text-base-content/45">
          {{
            $t("quiz.graduation.passLine", {
              pass: GRADUATION_PASS,
              per: GRADUATION_PER_DRILL,
            })
          }}
        </span>
      </template>
    </div>

    <div class="space-y-1.5">
      <h3 class="text-xs font-medium text-base-content/65">
        {{ $t("quiz.overview.weakest") }}
      </h3>
      <div v-if="weakest.length" class="flex flex-wrap gap-1.5">
        <span
          v-for="item in weakest"
          :key="`${item.drill}:${item.conceptKey}`"
          class="badge badge-ghost badge-sm gap-1"
          :title="
            $t('quiz.overview.weakestTip', {
              attempts: item.attempts,
              exacts: item.exacts,
            })
          "
        >
          <span class="text-[10px] text-base-content/55">
            {{ $t(`quiz.type.${item.drill}`) }}
          </span>
          <ChordName
            v-if="item.root && item.chordType"
            :chord="`${item.root}${item.chordType}`"
            size="sm"
          />
          <span v-else class="text-[10px] font-semibold">
            {{ typeLabel(item.chordType) }}
          </span>
        </span>
      </div>
      <p v-else class="text-[11px] text-base-content/45">
        {{
          hasProgress ? $t("quiz.overview.allClear") : $t("quiz.overview.empty")
        }}
      </p>
    </div>
  </section>
</template>
