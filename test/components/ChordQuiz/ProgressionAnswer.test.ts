import { describe, expect, it, vi, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import type { ProgressionQuestion } from "@/types";

const NOTE_BUTTONS = [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71];

vi.mock("@/components/PianoKeyboard", () => ({
  PianoKeyboard: defineComponent({
    name: "PianoKeyboardStub",
    props: {
      id: { type: String, default: "" },
      keyboard: { type: Object, default: () => ({}) },
      midi: { type: Array, default: () => [] },
      targets: { type: Array, default: () => [] },
      clickable: { type: Boolean, default: false },
      sustainMode: { type: Boolean, default: false },
    },
    emits: ["noteClick"],
    setup(props, { emit }) {
      return () =>
        h(
          "div",
          { class: "kb-stub" },
          NOTE_BUTTONS.map((midi) =>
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

const { default: ProgressionAnswer } =
  await import("@/views/ChordQuiz/components/ProgressionAnswer.vue");

const QUESTION: ProgressionQuestion = {
  kind: "progression",
  id: 0,
  style: "jazz",
  entryId: "jazz-ii-v-i",
  nameKey: "jazzIivI",
  tonic: "C",
  chords: [
    {
      symbol: "Dm7",
      roman: "ii7",
      chordNotes: ["D", "F", "A", "C"],
      targetPitchClasses: [0, 2, 5, 9],
      playMidi: [62, 65, 69, 72],
    },
    {
      symbol: "G7",
      roman: "V7",
      chordNotes: ["G", "B", "D", "F"],
      targetPitchClasses: [2, 5, 7, 11],
      playMidi: [67, 71, 74, 77],
    },
    {
      symbol: "CM7",
      roman: "Imaj7",
      chordNotes: ["C", "E", "G", "B"],
      targetPitchClasses: [0, 4, 7, 11],
      playMidi: [60, 64, 67, 71],
    },
  ],
};

const i18n = createI18n({
  legacy: false,
  locale: "zh",
  messages: { zh: {} },
  missingWarn: false,
  fallbackWarn: false,
});

function mountAnswer() {
  return mount(ProgressionAnswer, {
    props: {
      question: QUESTION,
      keyboardRange: "medium",
      answered: false,
      result: null,
      soundEnabled: false,
      soundReady: false,
    },
    global: { plugins: [i18n] },
  });
}

/** i18n 消息为空时，按钮文本就是键名——用它定位按钮 */
async function clickByLabel(wrapper: VueWrapper, key: string) {
  const btn = wrapper.findAll("button").find((b) => b.text().includes(key));
  if (!btn) throw new Error(`找不到按钮: ${key}`);
  await btn.trigger("click");
}

async function clickNotes(wrapper: VueWrapper, pitchClasses: number[]) {
  for (const pc of pitchClasses) {
    await wrapper.find(`.note-${60 + pc}`).trigger("click");
  }
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe("ProgressionAnswer", () => {
  it("三个和弦全对：汇总 exact 且得分 1", async () => {
    const wrapper = mountAnswer();

    for (const chord of QUESTION.chords) {
      await clickNotes(wrapper, chord.targetPitchClasses);
      await clickByLabel(wrapper, "quiz.composition.submit");
      if (chord !== QUESTION.chords[2]) {
        await clickByLabel(wrapper, "quiz.progression.nextChord");
      }
    }

    const submitted = wrapper.emitted("submit")?.[0]?.[0] as {
      points: number;
      exact: boolean;
      chordsTotal: number;
      chordsExact: number;
    };
    expect(submitted.chordsTotal).toBe(3);
    expect(submitted.chordsExact).toBe(3);
    expect(submitted.exact).toBe(true);
    expect(submitted.points).toBe(1);
  });

  it("第二个和弦漏一个音：整题不全对，逐和弦全对数减一", async () => {
    const wrapper = mountAnswer();

    // 第 1 个和弦全对
    await clickNotes(wrapper, QUESTION.chords[0].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");
    await clickByLabel(wrapper, "quiz.progression.nextChord");

    // 第 2 个和弦漏掉 F(5)
    await clickNotes(wrapper, [2, 7, 11]);
    await clickByLabel(wrapper, "quiz.composition.submit");
    await clickByLabel(wrapper, "quiz.progression.nextChord");

    // 第 3 个和弦全对
    await clickNotes(wrapper, QUESTION.chords[2].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");

    const submitted = wrapper.emitted("submit")?.[0]?.[0] as {
      points: number;
      exact: boolean;
      chordsTotal: number;
      chordsExact: number;
    };
    expect(submitted.chordsExact).toBe(2);
    expect(submitted.exact).toBe(false);
    expect(submitted.points).toBe(0.92); // (1 + 0.75 + 1) / 3
  });

  it("判定后键盘不可再点，需先按下一个和弦", async () => {
    const wrapper = mountAnswer();
    await clickNotes(wrapper, QUESTION.chords[0].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");

    const note = wrapper.find(".note-60");
    expect(note.attributes("disabled")).toBeDefined();
    expect(wrapper.text()).toContain("quiz.progression.nextChord");
  });

  it("最后一个和弦提交后直接出汇总，不再要求「下一个」", async () => {
    const wrapper = mountAnswer();
    await clickNotes(wrapper, QUESTION.chords[0].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");
    await clickByLabel(wrapper, "quiz.progression.nextChord");
    await clickNotes(wrapper, QUESTION.chords[1].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");
    await clickByLabel(wrapper, "quiz.progression.nextChord");
    await clickNotes(wrapper, QUESTION.chords[2].targetPitchClasses);
    await clickByLabel(wrapper, "quiz.composition.submit");

    expect(wrapper.emitted("submit")).toHaveLength(1);
  });
});
