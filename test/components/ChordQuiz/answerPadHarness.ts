import { beforeEach, vi } from "vitest";
import { defineComponent, h } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";

vi.mock("@/components/PianoKeyboard", () => ({
  PianoKeyboard: defineComponent({
    name: "PianoKeyboardStub",
    props: {
      id: { type: String, default: "" },
      keyboard: { type: Object, default: () => ({}) },
      midi: { type: Array, default: () => [] },
      targets: { type: Array, default: () => [] },
      correct: { type: Array, default: () => [] },
      wrong: { type: Array, default: () => [] },
      missing: { type: Array, default: () => [] },
      clickable: { type: Boolean, default: false },
      sustainMode: { type: Boolean, default: false },
    },
    emits: ["noteClick"],
    setup(props, { emit }) {
      const keys = Array.from({ length: 25 }, (_, i) => 48 + i);
      return () =>
        h(
          "div",
          {
            class: "kb-stub",
            "data-midi": (props.midi as number[]).join(","),
            "data-targets": (props.targets as number[]).join(","),
            "data-correct": (props.correct as number[]).join(","),
            "data-wrong": (props.wrong as number[]).join(","),
            "data-missing": (props.missing as number[]).join(","),
            "data-clickable": String(props.clickable),
          },
          keys.map((midi) =>
            h("button", {
              key: midi,
              class: `note-${midi}`,
              disabled: !props.clickable,
              onClick: () => emit("noteClick", midi),
            }),
          ),
        );
    },
  }),
}));

export const { default: AnswerPad } =
  await import("@/views/ChordQuiz/components/AnswerPad.vue");

import { generateNotesQuestion } from "@/utils/chordQuiz/drills";
import type {
  AnswerResult,
  NotesDisplay,
  ProgressionQuestion,
  QuizQuestion,
} from "@/types";

export function makeI18n() {
  return createI18n({
    legacy: false,
    locale: "zh",
    messages: { zh },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
});

export interface MountOptions {
  answered?: boolean;
  result?: AnswerResult | null;
  notesDisplay?: NotesDisplay;
  soundEnabled?: boolean;
  soundReady?: boolean;
  showPiano?: boolean;
  showIntervals?: boolean;
}

export function mountPad(question: QuizQuestion, options: MountOptions = {}) {
  return mount(AnswerPad, {
    props: {
      question,
      keyboardRange: "medium" as const,
      showPiano: options.showPiano ?? true,
      showIntervals: options.showIntervals ?? false,
      notesDisplay: options.notesDisplay ?? "name",
      answered: options.answered ?? false,
      result: options.result ?? null,
      soundEnabled: options.soundEnabled ?? false,
      soundReady: options.soundReady ?? false,
    },
    global: { plugins: [makeI18n()] },
  });
}

export function clickNote(wrapper: VueWrapper, midi: number) {
  return wrapper.find(`.note-${midi}`).trigger("click");
}

export function buttonByText(wrapper: VueWrapper, text: string) {
  const found = wrapper.findAll("button").find((b) => b.text().includes(text));
  if (!found) throw new Error(`未找到按钮: ${text}`);
  return found;
}

export const NOTES = generateNotesQuestion(
  { difficulty: "easy", root: "C", chordType: "M" },
  1,
)!;

export const PROGRESSION: ProgressionQuestion = {
  kind: "progression",
  id: 10,
  style: "pop",
  entryId: "test",
  nameKey: "pop1564",
  tonic: "C",
  chords: [
    {
      symbol: "C",
      root: "C",
      chordType: "M",
      roman: "I",
      chordNotes: ["C", "E", "G"],
      targetPitchClasses: [0, 4, 7],
      playMidi: [60, 64, 67],
    },
    {
      symbol: "G",
      root: "G",
      chordType: "M",
      roman: "V",
      chordNotes: ["G", "B", "D"],
      targetPitchClasses: [7, 11, 2],
      playMidi: [67, 71, 74],
    },
  ],
};
