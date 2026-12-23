import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import type { VueWrapper } from "@vue/test-utils";
import zh from "@/locales/zh.json";
import type { AnswerResult } from "@/types";
import { NOTES, buttonByText, mountPad } from "./answerPadHarness";

describe("AnswerPad 关闭钢琴：12 音级按钮替代输入", () => {
  it("隐藏钢琴并展示 12 个音级按钮，点选后可提交", async () => {
    const wrapper = mountPad(NOTES, { showPiano: false });
    expect(wrapper.find(".kb-stub").exists()).toBe(false);
    const buttons = wrapper.findAll("[data-pc]");
    expect(buttons).toHaveLength(12);
    expect(buttons.map((b) => b.text())).toContain("C♯");

    for (const pc of [0, 4, 7]) {
      await wrapper.find(`[data-pc="${pc}"]`).trigger("click");
    }
    expect(wrapper.find('[data-pc="0"]').attributes("data-state")).toBe(
      "active",
    );
    expect((wrapper.emitted("play") as number[][][]).length).toBe(3);

    await buttonByText(wrapper, zh.quiz.drill.submit).trigger("click");
    const payload = (wrapper.emitted("submit") as AnswerResult[][])[0]![0];
    expect(payload).toMatchObject({
      exact: true,
      points: 1,
      selectedPitchClasses: [0, 4, 7],
    });
  });

  it("判定回放时按钮显示绿/红/黄状态并锁定点击", async () => {
    const wrapper = mountPad(NOTES, {
      showPiano: false,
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
    expect(wrapper.find('[data-pc="0"]').attributes("data-state")).toBe(
      "correct",
    );
    expect(wrapper.find('[data-pc="2"]').attributes("data-state")).toBe(
      "wrong",
    );
    expect(wrapper.find('[data-pc="4"]').attributes("data-state")).toBe(
      "missing",
    );
    expect(wrapper.find('[data-pc="7"]').attributes("data-state")).toBe(
      "missing",
    );
    expect(wrapper.find('[data-pc="1"]').attributes("data-state")).toBe("idle");
    expect(
      (wrapper.find('[data-pc="0"]').element as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it("答题页快捷按钮可切换关闭/显示钢琴", async () => {
    const shown = mountPad(NOTES);
    await buttonByText(shown, zh.quiz.answerInput.hidePiano).trigger("click");
    expect(shown.emitted("update:showPiano")).toEqual([[false]]);

    const hidden = mountPad(NOTES, { showPiano: false });
    await buttonByText(hidden, zh.quiz.answerInput.showPiano).trigger("click");
    expect(hidden.emitted("update:showPiano")).toEqual([[true]]);
  });

  it("仅听辨题在关闭钢琴时提示改用音级按钮", () => {
    const wrapper = mountPad(NOTES, {
      showPiano: false,
      notesDisplay: "aural",
      soundEnabled: true,
      soundReady: true,
    });
    expect(wrapper.text()).toContain(zh.quiz.drill.auralPromptButtons);
  });
});

describe("AnswerPad 实时显示音程", () => {
  function intervalCells(wrapper: VueWrapper) {
    return wrapper.find("[data-answer-intervals]").findAll(".card");
  }

  it("默认关闭时不显示音程条", () => {
    const wrapper = mountPad(NOTES);
    expect(wrapper.find("[data-answer-intervals]").exists()).toBe(false);
  });

  it("开启后随点选实时高亮相对根音的音程（主题色）", async () => {
    const wrapper = mountPad(NOTES, { showIntervals: true, showPiano: false });
    expect(wrapper.find("[data-answer-intervals]").exists()).toBe(true);
    const cells = intervalCells(wrapper);
    expect(cells).toHaveLength(12);
    expect(cells.map((c) => c.text())).toContain("♭2");
    expect(cells[4].text()).toBe("3");
    expect(cells[4].classes()).not.toContain("bg-primary");

    await wrapper.find('[data-pc="4"]').trigger("click");
    expect(cells[4].classes()).toContain("bg-primary");
    expect(cells[7].classes()).not.toContain("bg-primary");
    expect(cells[7].classes()).not.toContain("bg-warning/15");

    await wrapper.find('[data-pc="7"]').trigger("click");
    expect(cells[0].classes()).not.toContain("bg-primary");
    expect(cells[4].classes()).toContain("bg-primary");
    expect(cells[7].classes()).toContain("bg-primary");

    await wrapper.find('[data-pc="0"]').trigger("click");
    expect(cells[0].classes()).toContain("bg-primary");
    expect(cells[4].classes()).toContain("bg-primary");
    expect(cells[7].classes()).toContain("bg-primary");
  });

  it("判定后按对错三色标出选对 / 多选 / 漏选音程", async () => {
    const wrapper = mountPad(NOTES, {
      showIntervals: true,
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
    const cells = intervalCells(wrapper);
    expect(cells[0].attributes("data-state")).toBe("hit");
    expect(cells[0].classes()).toContain("bg-success");
    expect(cells[2].attributes("data-state")).toBe("extra");
    expect(cells[2].classes()).toContain("bg-error");
    expect(cells[2].classes()).toContain("line-through");
    expect(cells[4].attributes("data-state")).toBe("missing");
    expect(cells[4].classes()).toContain("bg-warning");
    expect(cells[7].attributes("data-state")).toBe("missing");
    expect(cells[7].classes()).toContain("bg-warning");
    expect(cells[1].attributes("data-state")).toBe("idle");
    expect(cells[1].classes()).toContain("bg-base-200");
  });

  it("答题页快捷按钮可切换显示/隐藏音程", async () => {
    const hidden = mountPad(NOTES);
    await buttonByText(hidden, zh.quiz.answerInput.showIntervals).trigger(
      "click",
    );
    expect(hidden.emitted("update:showIntervals")).toEqual([[true]]);

    const shown = mountPad(NOTES, { showIntervals: true });
    await buttonByText(shown, zh.quiz.answerInput.hideIntervals).trigger(
      "click",
    );
    expect(shown.emitted("update:showIntervals")).toEqual([[false]]);
  });
});
