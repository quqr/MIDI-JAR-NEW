import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import zh from "@/locales/zh.json";
import ChordName from "@/components/ChordName/ChordName.vue";
import type { AnswerResult } from "@/types";
import {
  generateAvoidQuestion,
  generateNotesQuestion,
  generateOmitQuestion,
} from "@/utils/chordQuiz/drills";
import {
  NOTES,
  PROGRESSION,
  buttonByText,
  clickNote,
  mountPad,
} from "./answerPadHarness";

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

  it("题面与进行 chips 用 ChordName 渲染（BmMaj7 不显示成 Bm/ma7）", async () => {
    const q = generateNotesQuestion(
      { difficulty: "intermediate", root: "B", chordType: "mMaj7" },
      50,
    )!;
    const wrapper = mountPad(q);
    expect(wrapper.find(".text-accent").text()).toBe("BmMaj7");
    expect(wrapper.html()).not.toContain("m/ma7");
    const prog = mountPad(PROGRESSION);
    expect(prog.findAllComponents(ChordName).length).toBeGreaterThanOrEqual(2);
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
    expect(wrapper.text()).toContain(zh.quiz.drill.headlineFast);

    const selectionRow = wrapper.find("[data-feedback-row='selection']");
    const answerRow = wrapper.find("[data-feedback-row='answer']");
    expect(selectionRow.text()).toContain(zh.quiz.drill.yourSelection);
    expect(answerRow.text()).toContain(zh.quiz.drill.answers.notes);
    expect(
      selectionRow
        .findAll("[data-tone]")
        .map((n) => [n.text(), n.attributes("data-tone")]),
    ).toEqual([
      ["C", "hit"],
      ["E", "hit"],
      ["G", "hit"],
    ]);
    expect(
      answerRow
        .findAll("[data-tone]")
        .every((n) => n.attributes("data-tone") === "hit"),
    ).toBe(true);
    expect(wrapper.find("[data-feedback-summary]").text()).toContain(
      zh.quiz.drill.summary
        .replace("{hit}", "3")
        .replace("{missing}", "0")
        .replace("{extra}", "0"),
    );
    expect(wrapper.text()).toContain(zh.quiz.drill.legend);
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
    expect(wrapper.text()).toContain(zh.quiz.drill.headlineWrong);

    const selectionRow = wrapper.find("[data-feedback-row='selection']");
    const answerRow = wrapper.find("[data-feedback-row='answer']");
    expect(
      selectionRow
        .findAll("[data-tone]")
        .map((n) => [n.text(), n.attributes("data-tone")]),
    ).toEqual([
      ["C", "hit"],
      ["D", "extra"],
    ]);
    expect(
      answerRow
        .findAll("[data-tone]")
        .map((n) => [n.text(), n.attributes("data-tone")]),
    ).toEqual([
      ["C", "hit"],
      ["E", "missing"],
      ["G", "missing"],
    ]);
    expect(answerRow.text()).toContain(zh.quiz.drill.answers.notes);
    expect(wrapper.find("[data-feedback-summary]").text()).toContain(
      "选对 1 · 漏选 2 · 多选 1",
    );
    expect(wrapper.text()).toContain(zh.quiz.drill.legend);

    const avoidRow = wrapper.find("[data-rule-avoid]");
    expect(avoidRow.exists()).toBe(true);
    expect(avoidRow.classes()).not.toContain("text-warning");
  });
});

describe("AnswerPad 纠正反馈（并排对比 + 题型语义标签）", () => {
  it("omit / keep / avoid 的正确答案行标签按题型语义化，空集显示占位文案", async () => {
    const wrongResult: AnswerResult = {
      points: 0,
      exact: false,
      elapsedMs: 0,
      wrongClicks: 0,
      hintPlays: 0,
      chordsTotal: 1,
      chordsExact: 0,
      selectedPitchClasses: [],
    };
    for (const [variant, label] of [
      ["omit", zh.quiz.drill.answers.omit],
      ["keep", zh.quiz.drill.answers.keep],
    ] as const) {
      const q = generateOmitQuestion(
        { difficulty: "easy", root: "C", chordType: "M", variant },
        21,
      )!;
      const wrapper = mountPad(q, { answered: true, result: wrongResult });
      await nextTick();
      const answerRow = wrapper.find("[data-feedback-row='answer']");
      expect(answerRow.text()).toContain(label);
      expect(wrapper.find("[data-feedback-row='selection']").text()).toContain(
        zh.quiz.drill.emptySelection,
      );
      expect(answerRow.findAll("[data-tone='missing']").length).toBeGreaterThan(
        0,
      );
    }

    const avoid = generateAvoidQuestion(
      { difficulty: "easy", root: "C", chordType: "m" },
      22,
    )!;
    const avoidWrapper = mountPad(avoid, {
      answered: true,
      result: { ...wrongResult, exact: true, points: 1, chordsExact: 1 },
    });
    await nextTick();
    const avoidAnswer = avoidWrapper.find("[data-feedback-row='answer']");
    expect(avoidAnswer.text()).toContain(zh.quiz.drill.answers.avoid);
    expect(avoidAnswer.text()).toContain(zh.quiz.drill.emptyAnswer);
    expect(
      avoidWrapper.find("[data-feedback-row='selection']").text(),
    ).toContain(zh.quiz.drill.emptySelection);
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
    expect(wrapper.text()).toContain(zh.quiz.drill.headlineCorrect);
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
    expect(wrapper.text()).toContain(zh.quiz.drill.headlineWrong);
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
    expect(wrapper.text()).toContain(zh.quiz.drill.headlineCorrect);
    expect(wrapper.find("[data-rule-type='M']").exists()).toBe(true);
    expect(wrapper.find(".kb-stub").attributes("data-correct")).toBe(
      "55,59,50",
    );
    expect(wrapper.find(".kb-stub").attributes("data-wrong")).toBe("");
    expect(wrapper.find(".kb-stub").attributes("data-missing")).toBe("");
    expect(wrapper.text()).not.toContain(zh.quiz.progression.nextChord);
  });
});
