import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick } from "vue";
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

const { default: AnswerPad } =
  await import("@/views/ChordQuiz/components/AnswerPad.vue");

import {
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
} from "@/utils/chordQuiz/drills";
import type {
  AnswerResult,
  NotesDisplay,
  ProgressionQuestion,
  QuizQuestion,
} from "@/types";

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: "zh",
    messages: { zh },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
});

interface MountOptions {
  answered?: boolean;
  result?: AnswerResult | null;
  notesDisplay?: NotesDisplay;
  soundEnabled?: boolean;
  soundReady?: boolean;
}

function mountPad(question: QuizQuestion, options: MountOptions = {}) {
  return mount(AnswerPad, {
    props: {
      question,
      keyboardRange: "medium" as const,
      notesDisplay: options.notesDisplay ?? "name",
      answered: options.answered ?? false,
      result: options.result ?? null,
      soundEnabled: options.soundEnabled ?? false,
      soundReady: options.soundReady ?? false,
    },
    global: { plugins: [makeI18n()] },
  });
}

function clickNote(wrapper: VueWrapper, midi: number) {
  return wrapper.find(`.note-${midi}`).trigger("click");
}

function buttonByText(wrapper: VueWrapper, text: string) {
  const found = wrapper
    .findAll("button")
    .find((b) => b.text().includes(text));
  if (!found) throw new Error(`未找到按钮: ${text}`);
  return found;
}

const NOTES = generateNotesQuestion(
  { difficulty: "easy", root: "C", chordType: "M" },
  1,
)!;

const PROGRESSION: ProgressionQuestion = {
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

describe("AnswerPad 核心题型", () => {
  it("notes：钢琴点全部构成音提交 exact", async () => {
    const wrapper = mountPad(NOTES);
    expect(wrapper.find(".kb-stub").exists()).toBe(true);
    for (const midi of [60, 64, 67]) await clickNote(wrapper, midi);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const emitted = wrapper.emitted("submit") as AnswerResult[][];
    expect(emitted).toHaveLength(1);
    expect(emitted[0]![0]).toMatchObject({
      exact: true,
      points: 1,
      chordsTotal: 1,
      chordsExact: 1,
      selectedPitchClasses: [0, 4, 7],
    });
  });

  it("notes：跨八度同音级点击视为取消", async () => {
    const wrapper = mountPad(NOTES);
    await clickNote(wrapper, 60);
    await clickNote(wrapper, 72);
    await clickNote(wrapper, 64);
    await clickNote(wrapper, 67);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.selectedPitchClasses).toEqual([4, 7]);
  });

  it("空选也可提交（提交按钮不因空选禁用）", async () => {
    const wrapper = mountPad(NOTES);
    const submit = buttonByText(wrapper, zh.quiz.drill.submit);
    expect((submit.element as HTMLButtonElement).disabled).toBe(false);
    await submit.trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.selectedPitchClasses).toEqual([]);
  });

  it("omit：全键可点，点根音计错并判 extra", async () => {
    const q = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M", variant: "omit" },
      2,
    )!;
    const wrapper = mountPad(q);
    await clickNote(wrapper, 60);
    await clickNote(wrapper, 67);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.wrongClicks).toBe(1);
    expect(payload.selectedPitchClasses).toEqual([0, 7]);
  });

  it("avoid：空集答案可空选提交并判全对", async () => {
    const q = generateAvoidQuestion(
      { difficulty: "easy", root: "C", chordType: "m" },
      3,
    )!;
    const wrapper = mountPad(q);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(true);
    expect(payload.selectedPitchClasses).toEqual([]);
  });

  it("作答中选中键仍用主题色，不提前泄露对错", async () => {
    const wrapper = mountPad(NOTES);
    await clickNote(wrapper, 60);
    const kb = wrapper.find(".kb-stub");
    expect(kb.attributes("data-midi")).toBe("60");
    expect(kb.attributes("data-correct")).toBe("");
    expect(kb.attributes("data-wrong")).toBe("");
    expect(kb.attributes("data-missing")).toBe("");
  });

  it("已作答全对：选对的键标绿，不显示红/黄，并显示规则卡", async () => {
    const wrapper = mountPad(NOTES, {
      answered: true,
      result: {
        points: 1,
        exact: true,
        fast: true,
        elapsedMs: 800,
        wrongClicks: 0,
        hintPlays: 0,
        chordsTotal: 1,
        chordsExact: 1,
        selectedPitchClasses: [0, 4, 7],
      },
    });
    await nextTick();
    const kb = wrapper.find(".kb-stub");
    expect(kb.attributes("data-midi")).toBe("");
    expect(kb.attributes("data-correct")).toBe("48,52,55");
    expect(kb.attributes("data-wrong")).toBe("");
    expect(kb.attributes("data-missing")).toBe("");
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(true);
    expect(wrapper.text()).toContain(zh.quiz.drill.fast);
  });

  it("答错回放：选对绿、选错红、漏选黄", async () => {
    const wrapper = mountPad(NOTES, {
      answered: true,
      result: {
        points: 0,
        exact: false,
        elapsedMs: 3000,
        wrongClicks: 1,
        hintPlays: 0,
        chordsTotal: 1,
        chordsExact: 0,
        selectedPitchClasses: [0, 2],
      },
    });
    await nextTick();
    const kb = wrapper.find(".kb-stub");
    expect(kb.attributes("data-midi")).toBe("");
    expect(kb.attributes("data-correct")).toBe("48");
    expect(kb.attributes("data-wrong")).toBe("50");
    expect(kb.attributes("data-missing")).toBe("52,55");
    expect(wrapper.text()).toContain(zh.quiz.drill.partial);
  });
});

describe("AnswerPad notes 题面（仅听辨）", () => {
  it("仅听辨且可播放：隐藏和弦名、进入题目自动播一次", () => {
    const wrapper = mountPad(NOTES, {
      notesDisplay: "aural",
      soundEnabled: true,
      soundReady: true,
    });
    expect(wrapper.text()).toContain("?");
    expect(wrapper.text()).not.toContain(NOTES.symbol);
    const plays = wrapper.emitted("play") as number[][][];
    expect(plays).toHaveLength(1);
    expect(plays[0]![0]).toEqual(NOTES.playMidi);
  });

  it("仅听辨但音源不可用：回退显示和弦名并提示", () => {
    const wrapper = mountPad(NOTES, { notesDisplay: "aural" });
    expect(wrapper.text()).toContain(NOTES.symbol);
    expect(wrapper.text()).toContain(zh.quiz.soundUnavailable);
    expect(wrapper.emitted("play")).toBeUndefined();
  });

  it("默认题面显示和弦名", () => {
    const wrapper = mountPad(NOTES);
    expect(wrapper.text()).toContain(NOTES.symbol);
  });
});

describe("AnswerPad 进行题复用同一答案页", () => {
  it("逐和弦作答：答对后展示反馈与规则卡，再进入下一和弦并汇总提交", async () => {
    const wrapper = mountPad(PROGRESSION);
    for (const midi of [60, 64, 67]) await clickNote(wrapper, midi);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");

    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(true);
    expect(wrapper.text()).toContain(zh.quiz.drill.exact);
    expect(wrapper.find(".kb-stub").attributes("data-clickable")).toBe("false");

    await buttonByText(wrapper, zh.quiz.progression.nextChord).trigger("click");
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(false);
    expect(wrapper.find(".kb-stub").attributes("data-clickable")).toBe("true");
    expect(wrapper.find(".kb-stub").attributes("data-correct")).toBe("");
    expect(wrapper.find(".kb-stub").attributes("data-midi")).toBe("");

    for (const midi of [67, 71, 62]) await clickNote(wrapper, midi);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");

    const emitted = wrapper.emitted("submit") as AnswerResult[][];
    expect(emitted).toHaveLength(1);
    expect(emitted[0]![0]).toMatchObject({
      exact: true,
      points: 1,
      chordsTotal: 2,
      chordsExact: 2,
      selectedChordPitchClasses: [
        [0, 4, 7],
        [7, 11, 2],
      ],
    });
  });

  it("第二个和弦漏音：整题不全对，chordsExact 减一", async () => {
    const wrapper = mountPad(PROGRESSION);
    for (const midi of [60, 64, 67]) await clickNote(wrapper, midi);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    await buttonByText(wrapper, zh.quiz.progression.nextChord).trigger("click");
    for (const midi of [67, 71]) await clickNote(wrapper, midi);
    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.chordsTotal).toBe(2);
    expect(payload.chordsExact).toBe(1);
    expect(payload.points).toBeLessThan(1);
    expect(wrapper.text()).toContain(zh.quiz.drill.partial);
  });

  it("已作答回看：恢复各和弦状态并显示最后一个和弦的反馈", async () => {
    const result: AnswerResult = {
      points: 1,
      exact: true,
      wrongClicks: 0,
      hintPlays: 0,
      chordsTotal: 2,
      chordsExact: 2,
      selectedChordPitchClasses: [
        [0, 4, 7],
        [7, 11, 2],
      ],
    };
    const wrapper = mountPad(PROGRESSION, { answered: true, result });
    await nextTick();
    expect(wrapper.text()).toContain(zh.quiz.drill.exact);
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(true);
    expect(wrapper.find(".kb-stub").attributes("data-correct")).toBe("55,59,50");
    expect(wrapper.find(".kb-stub").attributes("data-wrong")).toBe("");
    expect(wrapper.find(".kb-stub").attributes("data-missing")).toBe("");
    expect(wrapper.text()).not.toContain(zh.quiz.progression.nextChord);
  });
});
