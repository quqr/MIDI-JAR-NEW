<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { getCatalogEntry } from "@/utils/chordQuiz/catalog";
import {
  AVOID_REASON_KEYS,
  DEGREE_SEMITONE,
  prettyDegree,
  resolveChordRule,
} from "@/utils/chordQuiz/chordRules";
import { pitchClassOf } from "@/components/PianoKeyboard/utils";
import ChordName from "@/components/ChordName/ChordName.vue";
import { buildSymbol, getChordNoteNames } from "@/utils/chordQuiz/generator";
import { pcName } from "../utils";

const props = withDefaults(
  defineProps<{
    chordType: string;
    root: string;
    /** 是否展示避免音行 */
    showAvoid?: boolean;
  }>(),
  { showAvoid: true },
);

const { t } = useI18n();

const entry = computed(() => getCatalogEntry(props.chordType));
const rule = computed(() => resolveChordRule(props.chordType));
const rootPc = computed(() => pitchClassOf(props.root) ?? 0);
const noteNames = computed(() =>
  getChordNoteNames(props.root, props.chordType),
);

interface DegreeItem {
  degree: string;
  pretty: string;
  note: string;
  role: "root" | "keep" | "omit";
}

const items = computed<DegreeItem[]>(() => {
  const e = entry.value;
  const r = rule.value;
  if (!e || !r) return [];
  return e.degrees.map((degree, index) => {
    let role: DegreeItem["role"] = "omit";
    if (degree === "1") role = "root";
    else if (r.keep.includes(degree)) role = "keep";
    return {
      degree,
      pretty: prettyDegree(degree),
      note: noteNames.value[index] ?? pcName(rootPc.value),
      role,
    };
  });
});

const avoidNotes = computed(() => {
  const r = rule.value;
  if (!r) return [];
  return r.avoid.map((degree) => {
    const semi = DEGREE_SEMITONE[degree] ?? 0;
    return {
      degree,
      pretty: prettyDegree(degree),
      note: pcName((rootPc.value + semi) % 12),
    };
  });
});

const avoidReason = computed(() => {
  const reason = rule.value?.avoidReason;
  return reason ? t(AVOID_REASON_KEYS[reason]) : "";
});

function roleClass(role: DegreeItem["role"]): string {
  if (role === "keep")
    return "bg-primary/10 text-primary border-primary/25 font-semibold";
  if (role === "omit")
    return "bg-base-200/70 text-base-content/55 border-base-content/10 border-dashed";
  return "bg-base-200 text-base-content/80 border-base-content/15";
}
</script>

<template>
  <div
    v-if="entry && rule"
    class="w-full rounded-xl bg-base-200/50 border border-base-content/10 px-3 py-2.5 text-xs space-y-2"
    :data-rule-type="chordType"
  >
    <div class="flex flex-wrap items-center gap-1.5">
      <ChordName :chord="buildSymbol(root, chordType)" size="sm" />
      <span class="font-semibold text-base-content/80">
        {{ t(`quiz.catalog.${entry.nameKey}`) }}
      </span>
      <span
        v-for="item in items"
        :key="item.degree"
        class="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono"
        :class="roleClass(item.role)"
        :data-role="item.role"
        :title="t(`quiz.rules.role.${item.role}`)"
      >
        <span class="font-bold">{{ item.note }}</span>
        <span class="text-[10px] opacity-70">{{ item.pretty }}</span>
        <span v-if="item.role !== 'root'" class="text-[10px] opacity-80">
          · {{ t(`quiz.rules.role.${item.role}`) }}
        </span>
      </span>
    </div>
    <div class="flex flex-wrap gap-x-4 gap-y-1 text-base-content/65">
      <span>
        {{ t("quiz.rules.keepLabel") }}:
        <span class="font-mono text-base-content/85">
          {{ rule.keep.map(prettyDegree).join(" ") || "—" }}
        </span>
      </span>
      <span>
        {{ t("quiz.rules.omitLabel") }}:
        <span class="font-mono text-base-content/85">
          {{ rule.omit.map(prettyDegree).join(" ") || "—" }}
        </span>
      </span>
      <span>
        {{ t("quiz.rules.rootLabel") }}:
        {{
          rule.rootOmittable
            ? t("quiz.rules.rootOmittable")
            : t("quiz.rules.rootRequired")
        }}
      </span>
    </div>
    <div
      v-if="showAvoid"
      class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-base-content/75"
      data-rule-avoid
    >
      <span class="font-medium"> {{ t("quiz.rules.avoidLabel") }}: </span>
      <template v-if="avoidNotes.length">
        <span
          v-for="item in avoidNotes"
          :key="item.degree"
          class="font-mono font-semibold underline decoration-base-content/40 decoration-dotted underline-offset-2"
        >
          {{ item.note }}（{{ item.pretty }}）
        </span>
        <span class="text-base-content/55">· {{ avoidReason }}</span>
      </template>
      <span v-else class="text-base-content/55">
        {{ t("quiz.rules.noAvoid") }}
      </span>
    </div>
  </div>
</template>
