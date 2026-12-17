<script setup lang="ts">
import type {
  AnswerResult,
  DisplayMode,
  KeyboardRange,
  QuizQuestion,
} from "@/types";
import QuestionDisplay from "./QuestionDisplay.vue";
import AnswerOptions from "./AnswerOptions.vue";
import NotesAnswer from "./NotesAnswer.vue";
import OmitAnswer from "./OmitAnswer.vue";
import AvoidAnswer from "./AvoidAnswer.vue";
import ProgressionAnswer from "./ProgressionAnswer.vue";

const props = defineProps<{
  question: QuizQuestion;
  displayMode: DisplayMode;
  keyboardRange: KeyboardRange;
  soundEnabled: boolean;
  soundReady: boolean;
  answered: boolean;
  selectedIndex: number;
  result: AnswerResult | null;
}>();

const emit = defineEmits<{
  select: [index: number];
  submit: [result: AnswerResult];
  play: [midis: number[]];
}>();
</script>

<template>
  <div class="w-full flex flex-col items-center gap-4">
    <template v-if="question.kind === 'recognition'">
      <QuestionDisplay
        :question="question"
        :display-mode="displayMode"
        :keyboard-range="keyboardRange"
        :sound-enabled="soundEnabled"
        :sound-ready="soundReady"
        @play="emit('play', question.playMidi)"
      />
      <AnswerOptions
        :options="question.options"
        :correct-index="question.correctIndex"
        :answered="answered"
        :selected-index="selectedIndex"
        @select="emit('select', $event)"
      />
    </template>

    <NotesAnswer
      v-else-if="question.kind === 'notes'"
      :question="question"
      :answered="answered"
      :result="result"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
    />

    <OmitAnswer
      v-else-if="question.kind === 'omit'"
      :question="question"
      :answered="answered"
      :result="result"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
    />

    <AvoidAnswer
      v-else-if="question.kind === 'avoid'"
      :question="question"
      :answered="answered"
      :result="result"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
    />

    <ProgressionAnswer
      v-else
      :question="question"
      :keyboard-range="keyboardRange"
      :answered="answered"
      :result="result"
      :sound-enabled="soundEnabled"
      :sound-ready="soundReady"
      @submit="emit('submit', $event)"
      @play="emit('play', $event)"
    />
  </div>
</template>
