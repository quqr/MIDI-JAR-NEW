<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useSettingsStore } from "@/stores";
import { createKeyboardSettingsFromPiano } from "@/utils/pianoUtils";
import {
  aggregateProgression,
  judgeDrillSelection,
  judgeSelection,
  type ChordVerdict,
} from "@/utils/chordQuiz/judge";
import type {
  AnswerResult,
  DrillQuestion,
  KeyboardRange,
  NotesDisplay,
  ProgressionChord,
  ProgressionQuestion,
  QuizQuestion,
} from "@/types";
import { RANGE_MIDI, midiForPitchClass, midiToPc } from "../utils";
import ChordName from "@/components/ChordName/ChordName.vue";
import AnswerInput from "./AnswerInput.vue";
import DrillFeedback from "./DrillFeedback.vue";
import ProgressionChips from "./ProgressionChips.vue";
import RuleSummary from "./RuleSummary.vue";

const props = withDefaults(
  defineProps<{
    question: QuizQuestion;
    keyboardRange: KeyboardRange;
    notesDisplay: NotesDisplay;
    answered: boolean;
    result: AnswerResult | null;
    soundEnabled: boolean;
    soundReady: boolean;
    showPiano?: boolean;
    showIntervals?: boolean;
  }>(),
  { showPiano: true, showIntervals: false },
);

const emit = defineEmits<{
  submit: [result: AnswerResult];
  play: [midis: number[]];
  "update:showPiano": [value: boolean];
  "update:showIntervals": [value: boolean];
}>();

const { t } = useI18n();
const settingsStore = useSettingsStore();

const progression = computed<ProgressionQuestion | null>(() =>
  props.question.kind === "progression" ? props.question : null,
);
const drill = computed<DrillQuestion | null>(() =>
  props.question.kind === "progression" ? null : props.question,
);

const chordIndex = ref(0);
const phase = ref<"selecting" | "judged">("selecting");
const verdicts = ref<Array<ChordVerdict | undefined>>([]);
const chordSelections = ref<number[][]>([]);
const chordWrongClicks = ref(0);
const totalWrongClicks = ref(0);
const progressionHintPlays = ref(0);

const selected = ref<number[]>([]);
const selectedMidis = ref<number[]>([]);
const wrongClicks = ref(0);
const hintPlays = ref(0);

const canPlay = computed(() => props.soundEnabled && props.soundReady);
const pianoVisible = computed(() => props.showPiano);
const keyboard = computed(
  () =>
    ({
      ...createKeyboardSettingsFromPiano(settingsStore.settings.piano),
      from: RANGE_MIDI[props.keyboardRange].fromName,
      to: RANGE_MIDI[props.keyboardRange].toName,
    }) as ReturnType<typeof createKeyboardSettingsFromPiano>,
);

const currentChord = computed<ProgressionChord | null>(
  () => progression.value?.chords[chordIndex.value] ?? null,
);
const isLastChord = computed(() => {
  const p = progression.value;
  return p ? chordIndex.value >= p.chords.length - 1 : false;
});
const isJudged = computed(
  () => Boolean(progression.value) && phase.value === "judged",
);
/** 作答控件锁定：已提交整题，或进行题当前和弦已判定 */
const locked = computed(() => props.answered || isJudged.value);

const isAural = computed(
  () => props.question.kind === "notes" && props.notesDisplay === "aural",
);
const hideSymbol = computed(
  () => isAural.value && canPlay.value && !props.answered,
);
const auralFallback = computed(() => isAural.value && !canPlay.value);

const answerSet = computed<number[]>(() => {
  const q = drill.value;
  if (q)
    return q.kind === "notes" ? q.targetPitchClasses : q.answerPitchClasses;
  return currentChord.value?.targetPitchClasses ?? [];
});
const playMidi = computed(() =>
  drill.value ? drill.value.playMidi : (currentChord.value?.playMidi ?? []),
);
const symbol = computed(() =>
  drill.value ? drill.value.symbol : (currentChord.value?.symbol ?? ""),
);
const ruleRoot = computed(() =>
  drill.value ? drill.value.root : (currentChord.value?.root ?? ""),
);
const ruleType = computed(() =>
  drill.value ? drill.value.chordType : (currentChord.value?.chordType ?? ""),
);

const prompt = computed(() => {
  const q = drill.value;
  if (!q) {
    const roman = currentChord.value?.roman;
    const instruction = t("quiz.drill.notesInstruction");
    return roman ? `${roman} · ${instruction}` : instruction;
  }
  if (q.kind === "notes") {
    return isAural.value && canPlay.value && !props.answered
      ? t(
          pianoVisible.value
            ? "quiz.drill.auralPrompt"
            : "quiz.drill.auralPromptButtons",
        )
      : t("quiz.drill.notesInstruction");
  }
  if (q.kind === "omit") {
    return q.variant === "omit"
      ? t("quiz.drill.omitPrompt")
      : t("quiz.drill.keepPrompt");
  }
  return t("quiz.drill.avoidPrompt");
});

const badgeText = computed(() => {
  const q = drill.value;
  if (q?.kind === "omit") {
    return q.variant === "omit"
      ? t("quiz.drill.omitTag")
      : t("quiz.drill.keepTag");
  }
  return hideSymbol.value ? t("quiz.notesDisplay.aural") : "";
});
const badgeClass = computed(() => {
  const q = drill.value;
  if (q?.kind === "omit") {
    return q.variant === "omit"
      ? "badge-soft badge-warning"
      : "badge-soft badge-primary";
  }
  return "badge-soft badge-info";
});

const drillVerdict = computed(() =>
  judgeDrillSelection(answerSet.value, selected.value),
);
const judgedVerdict = computed<ChordVerdict | null>(
  () => verdicts.value[chordIndex.value] ?? null,
);

/** 当前已判定的结果（核心题提交后 / 进行题当前和弦判定后），用于琴键绿红黄着色 */
const coloredVerdict = computed<{
  exact: boolean;
  missing: number[];
  extra: number[];
} | null>(() => {
  if (drill.value) return props.answered ? drillVerdict.value : null;
  if (phase.value !== "judged") return null;
  return verdicts.value[chordIndex.value] ?? null;
});
const toMidis = (pcs: readonly number[]) =>
  pcs.map((pc) => midiForPitchClass(pc, props.keyboardRange));
/** 作答中仍用主题色高亮；判定后改用绿/红/黄，避免选中的主题色与对错色混在一起 */
const activeMidis = computed(() =>
  coloredVerdict.value ? [] : selectedMidis.value,
);
const correctMidis = computed(() => {
  const v = coloredVerdict.value;
  if (!v) return [];
  const extra = new Set(v.extra);
  return toMidis(selected.value.filter((pc) => !extra.has(pc)));
});
const wrongMidis = computed(() => toMidis(coloredVerdict.value?.extra ?? []));
const missingMidis = computed(() =>
  toMidis(coloredVerdict.value?.missing ?? []),
);

interface FeedbackData {
  exact: boolean;
  missing: number[];
  extra: number[];
  fastMs?: number;
  elapsedMs?: number;
  fast?: boolean;
  hintPlays: number;
  /** 用户实际选择的音级（升序） */
  selected: number[];
  /** 正确答案音级（升序） */
  target: number[];
  /** 正确答案行的题型语义标签 */
  answerLabelKey: string;
}

/** 反馈区里「正确答案」行的标签按题型语义化：构成音 / 可省略 / 必须保留 / 应避免 */
const answerLabelKey = computed(() => {
  const q = drill.value;
  if (q?.kind === "omit") {
    return q.variant === "omit"
      ? "quiz.drill.answers.omit"
      : "quiz.drill.answers.keep";
  }
  if (q?.kind === "avoid") return "quiz.drill.answers.avoid";
  return "quiz.drill.answers.notes";
});

const sortedSelected = computed(() =>
  [...selected.value].sort((a, b) => a - b),
);
const sortedTarget = computed(() => [...answerSet.value].sort((a, b) => a - b));

const feedback = computed<FeedbackData | null>(() => {
  const q = drill.value;
  if (q) {
    if (!props.answered || !props.result) return null;
    const v = drillVerdict.value;
    return {
      exact: v.exact,
      missing: v.missing,
      extra: v.extra,
      fastMs: q.fastMs,
      elapsedMs: props.result.elapsedMs,
      fast: props.result.fast,
      hintPlays: hintPlays.value,
      selected: sortedSelected.value,
      target: sortedTarget.value,
      answerLabelKey: answerLabelKey.value,
    };
  }
  if (phase.value !== "judged") return null;
  const v = judgedVerdict.value;
  if (!v) return null;
  return {
    exact: v.exact,
    missing: v.missing,
    extra: v.extra,
    hintPlays: progressionHintPlays.value,
    selected: sortedSelected.value,
    target: sortedTarget.value,
    answerLabelKey: answerLabelKey.value,
  };
});
const showRule = computed(() =>
  drill.value ? props.answered : phase.value === "judged",
);

function initFromProps(): void {
  if (props.question.kind === "progression") {
    const p = props.question;
    const saved = props.result?.selectedChordPitchClasses;
    if (props.answered && saved) {
      verdicts.value = p.chords.map((chord, i) => {
        const sel = saved[i] ?? [];
        return {
          ...judgeSelection(chord.targetPitchClasses, sel, 0),
          symbol: chord.symbol,
        };
      });
      chordSelections.value = p.chords.map((_, i) => [...(saved[i] ?? [])]);
      chordIndex.value = p.chords.length - 1;
      phase.value = "judged";
      const last = chordSelections.value[chordIndex.value] ?? [];
      selected.value = [...last];
      selectedMidis.value = last.map((pc) =>
        midiForPitchClass(pc, props.keyboardRange),
      );
      totalWrongClicks.value = props.result?.wrongClicks ?? 0;
      progressionHintPlays.value = props.result?.hintPlays ?? 0;
      return;
    }
    if (props.answered) {
      chordIndex.value = Math.max(0, p.chords.length - 1);
      phase.value = "judged";
    }
    return;
  }
  if (!props.answered || !props.result) return;
  const pcs = [...(props.result.selectedPitchClasses ?? [])];
  selected.value = pcs;
  selectedMidis.value = pcs.map((pc) =>
    midiForPitchClass(pc, props.keyboardRange),
  );
  wrongClicks.value = props.result.wrongClicks;
  hintPlays.value = props.result.hintPlays;
}

onMounted(() => {
  initFromProps();
  if (isAural.value && canPlay.value && !props.answered) {
    emit("play", [...playMidi.value]);
  }
});

function handleNoteClick(midi: number): void {
  if (locked.value) return;
  const pc = midiToPc(midi);
  if (selected.value.includes(pc)) {
    selected.value = selected.value.filter((item) => item !== pc);
    selectedMidis.value = selectedMidis.value.filter(
      (item) => midiToPc(item) !== pc,
    );
    return;
  }
  selected.value = [...selected.value, pc];
  selectedMidis.value = [...selectedMidis.value, midi];
  if (!answerSet.value.includes(pc)) {
    if (progression.value) chordWrongClicks.value += 1;
    else wrongClicks.value += 1;
  }
  emit("play", [midi]);
}

function playChord(): void {
  if (!canPlay.value || locked.value) return;
  if (progression.value) progressionHintPlays.value += 1;
  else hintPlays.value += 1;
  emit("play", [...playMidi.value]);
}

function submitDrill(): void {
  const q = drill.value;
  if (!q || props.answered) return;
  const v = drillVerdict.value;
  emit("submit", {
    points: v.exact ? 1 : 0,
    exact: v.exact,
    wrongClicks: wrongClicks.value,
    hintPlays: hintPlays.value,
    chordsTotal: 1,
    chordsExact: v.exact ? 1 : 0,
    selectedPitchClasses: [...selected.value],
  });
}

function submitChord(): void {
  const p = progression.value;
  const chord = currentChord.value;
  if (!p || !chord || props.answered || phase.value === "judged") return;
  const verdict: ChordVerdict = {
    ...judgeSelection(
      chord.targetPitchClasses,
      selected.value,
      chordWrongClicks.value,
    ),
    symbol: chord.symbol,
  };
  const nextVerdicts = [...verdicts.value];
  nextVerdicts[chordIndex.value] = verdict;
  verdicts.value = nextVerdicts;
  const nextSelections = [...chordSelections.value];
  nextSelections[chordIndex.value] = [...selected.value];
  chordSelections.value = nextSelections;
  totalWrongClicks.value += chordWrongClicks.value;
  chordWrongClicks.value = 0;
  phase.value = "judged";
  if (!isLastChord.value) return;
  const list = p.chords.map(
    (_, i) => verdicts.value[i] ?? { ...verdict, symbol: "" },
  );
  const aggregate = aggregateProgression(
    list,
    totalWrongClicks.value,
    progressionHintPlays.value,
  );
  const allSelections = p.chords.map((_, i) => [
    ...(chordSelections.value[i] ?? []),
  ]);
  emit("submit", {
    points: aggregate.points,
    exact: aggregate.exact,
    wrongClicks: aggregate.wrongClicks,
    hintPlays: aggregate.hintPlays,
    chordsTotal: aggregate.chordsTotal,
    chordsExact: aggregate.chordsExact,
    selectedPitchClasses: [...selected.value],
    selectedChordPitchClasses: allSelections,
  });
}

function submitCurrent(): void {
  if (progression.value) submitChord();
  else submitDrill();
}

function nextChord(): void {
  if (!progression.value || props.answered || phase.value !== "judged") return;
  if (isLastChord.value) return;
  chordIndex.value += 1;
  selected.value = [];
  selectedMidis.value = [];
  chordWrongClicks.value = 0;
  phase.value = "selecting";
}
</script>

<template>
  <div class="w-full flex flex-col items-center gap-3">
    <ProgressionChips
      v-if="progression"
      :progression="progression"
      :chord-index="chordIndex"
      :phase="phase"
      :answered="answered"
      :verdicts="verdicts"
    />

    <div class="w-full bg-base-200/60 rounded-2xl px-3 py-3 space-y-3">
      <div class="text-center space-y-1">
        <p
          v-if="hideSymbol"
          class="text-2xl font-bold font-mono leading-none text-base-content/40"
        >
          ?
        </p>
        <ChordName v-else :chord="symbol" size="2xl" class="justify-center" />
        <span v-if="badgeText" class="badge badge-sm" :class="badgeClass">
          {{ badgeText }}
        </span>
        <p class="text-xs text-base-content/60 pt-1">{{ prompt }}</p>
        <p v-if="auralFallback" class="text-xs text-warning" role="status">
          {{ $t("quiz.soundUnavailable") }}
        </p>
      </div>
      <AnswerInput
        :show-piano="pianoVisible"
        :show-intervals="showIntervals"
        :keyboard="keyboard"
        :keyboard-range="keyboardRange"
        :active="activeMidis"
        :correct="correctMidis"
        :wrong="wrongMidis"
        :missing="missingMidis"
        :root="ruleRoot"
        :selected-pitch-classes="selected"
        :target-pitch-classes="answerSet"
        :revealed="showRule"
        :clickable="!locked"
        @note-click="handleNoteClick"
        @update:show-piano="emit('update:showPiano', $event)"
        @update:show-intervals="emit('update:showIntervals', $event)"
      />
    </div>

    <div class="flex items-center gap-3 flex-wrap justify-center">
      <button
        type="button"
        class="btn btn-outline btn-sm rounded-full"
        :disabled="!canPlay || locked"
        @click="playChord"
      >
        {{ $t("quiz.composition.playChord") }}
      </button>
      <span class="text-sm text-base-content/60 tabular-nums">
        {{ $t("quiz.drill.selectedCount", { count: selected.length }) }}
      </span>
      <template v-if="!answered">
        <button
          v-if="progression && phase === 'judged' && !isLastChord"
          type="button"
          class="btn btn-primary btn-sm rounded-full px-6"
          @click="nextChord"
        >
          {{ $t("quiz.progression.nextChord") }}
        </button>
        <button
          v-else-if="!(progression && phase === 'judged')"
          type="button"
          class="btn btn-primary btn-sm rounded-full px-6"
          @click="submitCurrent"
        >
          {{ $t("quiz.drill.submit") }}
        </button>
      </template>
    </div>

    <template v-if="feedback">
      <DrillFeedback
        :exact="feedback.exact"
        :fast-ms="feedback.fastMs"
        :elapsed-ms="feedback.elapsedMs"
        :fast="feedback.fast"
        :missing="feedback.missing"
        :extra="feedback.extra"
        :hint-plays="feedback.hintPlays"
        :selected="feedback.selected"
        :target="feedback.target"
        :answer-label-key="feedback.answerLabelKey"
      />
    </template>
    <RuleSummary
      v-if="showRule && ruleType && ruleRoot"
      :chord-type="ruleType"
      :root="ruleRoot"
    />
  </div>
</template>
