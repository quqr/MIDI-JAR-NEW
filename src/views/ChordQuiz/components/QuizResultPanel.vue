<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { GraduationResult, QuizStats } from "@/types";
import { GRADUATION_PASS, GRADUATION_PER_DRILL } from "@/types";
import type { DrillBreakdown } from "@/utils/chordQuiz/sessionHelpers";

interface PerQuestionItem {
  index: number;
  correct: boolean | null;
  time: number | null;
  points: number;
}

const props = defineProps<{
  accuracy: number;
  scorePct: number;
  stats: QuizStats;
  totalCount: number;
  avgTime: number;
  perQuestion: PerQuestionItem[];
  drillBreakdown?: DrillBreakdown | null;
  graduation?: GraduationResult | null;
  isGraduation?: boolean;
}>();

const emit = defineEmits<{
  again: [];
  redo: [];
  home: [];
}>();

const { t } = useI18n();

const DRILLS = ["notes", "omit", "avoid"] as const;

const drillRows = computed(() => {
  const b = props.drillBreakdown;
  if (!b) return [];
  return DRILLS.filter((drill) => b[drill].total > 0).map((drill) => {
    const slice = b[drill];
    return {
      drill,
      total: slice.total,
      answered: slice.answered,
      exact: slice.exact,
      fast: slice.fast,
      avgMs: slice.answered ? Math.round(slice.timeMs / slice.answered) : 0,
    };
  });
});

const graduationPassed = computed(() => {
  const g = props.graduation;
  if (!g) return false;
  return (
    g.notes >= GRADUATION_PASS &&
    g.omit >= GRADUATION_PASS &&
    g.avoid >= GRADUATION_PASS
  );
});

function barHeight(timing: number): string {
  const max = 5000;
  const ratio = Math.min(1, timing / max);
  return `${Math.round(12 + ratio * 36)}px`;
}

function quizItemTip(item: PerQuestionItem): string {
  const no = item.correct === null;
  const ok = item.correct === true;
  const head = `#${item.index + 1} · ${no ? t("quiz.unanswered") : ok ? t("quiz.correct") : t("quiz.wrong")}`;
  const score = no ? "" : ` · ${item.points.toFixed(2)}`;
  const time = item.time !== null ? ` · ${item.time}ms` : "";
  return `${head}${score}${time}`;
}
</script>

<template>
  <section
    class="card bg-base-100 shadow-sm border border-base-content/10 p-6 sm:p-8 space-y-6"
  >
    <h2
      class="text-lg font-bold text-center flex items-center justify-center gap-2"
    >
      <svg
        class="w-5 h-5 text-primary"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="8" r="6" />
        <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
      </svg>
      {{ $t("quiz.sessionDone") }}
    </h2>

    <div
      class="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-6"
    >
      <div class="flex flex-col items-center gap-1">
        <div
          class="radial-progress text-primary"
          style="--size: 7rem; --thickness: 0.5rem"
          role="progressbar"
          :aria-valuenow="accuracy"
          :style="{ '--value': accuracy }"
        >
          <span class="text-xl font-bold tabular-nums">{{ accuracy }}%</span>
        </div>
        <span class="text-xs text-base-content/50">
          {{ $t("quiz.exactRate") }}
        </span>
      </div>
      <div class="flex flex-col gap-2 w-full sm:w-auto sm:min-w-44">
        <div
          class="flex items-center justify-between gap-6 bg-base-200/50 rounded-xl px-4 py-2"
        >
          <span class="text-sm text-base-content/60">
            {{ $t("quiz.exactCount") }}
          </span>
          <span class="font-bold tabular-nums">
            {{ stats.correct }}/{{ totalCount }}
          </span>
        </div>
        <div
          class="flex items-center justify-between gap-6 bg-base-200/50 rounded-xl px-4 py-2"
        >
          <span class="text-sm text-base-content/60">
            {{ $t("quiz.totalScore") }}
          </span>
          <span class="font-bold tabular-nums text-primary">
            {{ scorePct }}
          </span>
        </div>
        <div
          class="flex items-center justify-between gap-6 bg-base-200/50 rounded-xl px-4 py-2"
        >
          <span class="text-sm text-base-content/60">
            {{ $t("quiz.bestStreak") }}
          </span>
          <span class="font-bold tabular-nums text-secondary">
            {{ stats.bestStreak }}
          </span>
        </div>
        <div
          class="flex items-center justify-between gap-6 bg-base-200/50 rounded-xl px-4 py-2"
        >
          <span class="text-sm text-base-content/60">
            {{ $t("quiz.avgTime") }}
          </span>
          <span class="font-bold tabular-nums"> {{ avgTime }}ms </span>
        </div>
        <div
          v-if="stats.hintPlays > 0"
          class="flex items-center justify-between gap-6 bg-base-200/50 rounded-xl px-4 py-2"
        >
          <span class="text-sm text-base-content/60">
            {{ $t("quiz.hintPlays") }}
          </span>
          <span class="font-bold tabular-nums text-warning">
            {{ stats.hintPlays }}
          </span>
        </div>
      </div>
    </div>

    <p class="text-[11px] text-center text-base-content/45 leading-relaxed">
      {{ $t("quiz.accuracyHint") }}
    </p>

    <div
      v-if="drillRows.length"
      class="rounded-xl bg-base-200/40 border border-base-content/5 px-4 py-3 space-y-2"
    >
      <div
        v-for="row in drillRows"
        :key="row.drill"
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs"
      >
        <span class="font-medium text-base-content/75">
          {{ $t(`quiz.type.${row.drill}`) }}
        </span>
        <span class="tabular-nums text-base-content/65">
          {{ $t("quiz.drill.fastCount", { fast: row.fast, total: row.total }) }}
          ·
          {{
            $t("quiz.drill.exactCount", {
              exact: row.exact,
              total: row.answered,
            })
          }}
          · {{ row.avgMs }}ms
        </span>
      </div>
    </div>

    <div
      v-if="isGraduation && graduation"
      class="rounded-xl border px-4 py-3 text-sm"
      :class="
        graduationPassed
          ? 'bg-success/10 border-success/30 text-success'
          : 'bg-warning/10 border-warning/30 text-warning'
      "
      role="status"
    >
      <p class="font-semibold">
        {{
          graduationPassed
            ? $t("quiz.graduation.pass")
            : $t("quiz.graduation.fail")
        }}
      </p>
      <p class="text-xs mt-1 tabular-nums text-base-content/70">
        {{
          $t("quiz.graduation.detail", {
            notes: graduation.notes,
            omit: graduation.omit,
            avoid: graduation.avoid,
            per: GRADUATION_PER_DRILL,
            pass: GRADUATION_PASS,
          })
        }}
      </p>
    </div>

    <div
      v-if="perQuestion.length"
      class="flex items-end justify-center gap-1 h-14"
      role="img"
      :aria-label="$t('quiz.perQuestionResult')"
    >
      <div
        v-for="item in perQuestion"
        :key="item.index"
        class="w-5 rounded-t-sm"
        :class="
          item.correct === null
            ? 'bg-base-content/15'
            : item.correct
              ? 'bg-success/70'
              : 'bg-error/70'
        "
        :style="{
          height: item.time !== null ? barHeight(item.time) : '12px',
        }"
        :title="quizItemTip(item)"
      />
    </div>
    <div class="flex justify-center gap-3 flex-wrap">
      <button
        type="button"
        class="btn btn-primary rounded-full px-6 min-h-11"
        @click="emit('again')"
      >
        {{ $t("quiz.again") }}
      </button>
      <button
        type="button"
        class="btn btn-outline rounded-full min-h-11"
        @click="emit('redo')"
      >
        {{ $t("quiz.redo") }}
      </button>
      <button
        type="button"
        class="btn btn-ghost rounded-full min-h-11"
        @click="emit('home')"
      >
        {{ $t("quiz.backHome") }}
      </button>
    </div>
  </section>
</template>
