import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { mount, type VueWrapper } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import AvoidAnswer from "@/views/ChordQuiz/components/AvoidAnswer.vue";
import NotesAnswer from "@/views/ChordQuiz/components/NotesAnswer.vue";
import OmitAnswer from "@/views/ChordQuiz/components/OmitAnswer.vue";
import {
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
} from "@/utils/chordQuiz/drills";
import type { AnswerResult, QuizQuestion } from "@/types";

function makeI18n() {
  return createI18n({
    legacy: false,
    locale: "zh",
    messages: { zh },
  });
}

function buttonByPc(wrapper: VueWrapper, pc: number) {
  const found = wrapper
    .findAll("button[data-pc]")
    .find((b) => b.attributes("data-pc") === String(pc));
  if (!found) throw new Error(`未找到音级按钮 ${pc}`);
  return found;
}

function submitButton(wrapper: VueWrapper) {
  const found = wrapper
    .findAll("button")
    .find((b) => b.text().includes("提交"));
  if (!found) throw new Error("未找到提交按钮");
  return found;
}

function baseProps<Q extends QuizQuestion>(question: Q) {
  return {
    question,
    answered: false,
    result: null as AnswerResult | null,
    soundEnabled: false,
    soundReady: false,
  };
}

describe("NotesAnswer", () => {
  const question = generateNotesQuestion(
    { difficulty: "easy", root: "C", chordType: "M" },
    1,
  )!;

  it("点对全部构成音后提交 exact", async () => {
    const wrapper = mount(NotesAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    for (const pc of [0, 4, 7]) {
      await buttonByPc(wrapper, pc).trigger("click");
    }
    await submitButton(wrapper).trigger("click");
    const emitted = wrapper.emitted("submit") as AnswerResult[][];
    expect(emitted).toHaveLength(1);
    expect(emitted[0]![0]).toMatchObject({
      exact: true,
      points: 1,
      chordsExact: 1,
      selectedPitchClasses: [0, 4, 7],
    });
  });

  it("漏音提交未全对，并带漏选音级", async () => {
    const wrapper = mount(NotesAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    await buttonByPc(wrapper, 0).trigger("click");
    await submitButton(wrapper).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.selectedPitchClasses).toEqual([0]);
  });

  it("已作答时回放结果并显示规则卡", async () => {
    const wrapper = mount(NotesAnswer, {
      props: {
        ...baseProps(question),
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
      },
      global: { plugins: [makeI18n()] },
    });
    await nextTick();
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(true);
    const pressed = wrapper
      .findAll("button[data-pc]")
      .filter((b) => b.attributes("aria-pressed") === "true")
      .map((b) => b.attributes("data-pc"));
    expect(pressed.sort()).toEqual(["0", "4", "7"]);
    expect(wrapper.text()).toContain("快速答对");
  });
});

describe("OmitAnswer", () => {
  it("keep 方向选错音判未全对", async () => {
    const question = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "M", variant: "keep" },
      2,
    )!;
    const wrapper = mount(OmitAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    await buttonByPc(wrapper, 7).trigger("click");
    await submitButton(wrapper).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(false);
    expect(payload.selectedPitchClasses).toEqual([7]);
  });

  it("omit 方向空选合法并判错（应为可省音）", async () => {
    const question = generateOmitQuestion(
      { difficulty: "easy", root: "C", chordType: "5", variant: "omit" },
      3,
    )!;
    expect(question.answerPitchClasses).toEqual([]);
    const wrapper = mount(OmitAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    await submitButton(wrapper).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(true);
    expect(payload.selectedPitchClasses).toEqual([]);
  });
});

describe("AvoidAnswer", () => {
  it("空集答案可直接空选提交", async () => {
    const question = generateAvoidQuestion(
      { difficulty: "easy", root: "C", chordType: "m" },
      4,
    )!;
    const wrapper = mount(AvoidAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    await submitButton(wrapper).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(true);
    expect(payload.selectedPitchClasses).toEqual([]);
  });

  it("选中避免音后提交 exact", async () => {
    const question = generateAvoidQuestion(
      { difficulty: "easy", root: "C", chordType: "M" },
      5,
    )!;
    const wrapper = mount(AvoidAnswer, {
      props: baseProps(question),
      global: { plugins: [makeI18n()] },
    });
    await buttonByPc(wrapper, 5).trigger("click");
    await submitButton(wrapper).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload.exact).toBe(true);
    expect(payload.selectedPitchClasses).toEqual([5]);
  });
});
