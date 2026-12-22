import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import QuizSetupPanel from "@/views/ChordQuiz/components/QuizSetupPanel.vue";

function makeI18n() {
  return createI18n({ legacy: false, locale: "zh", messages: { zh } });
}

function mountPanel(overrides: Record<string, unknown> = {}) {
  return mount(QuizSetupPanel, {
    props: {
      practiceMode: "notes" as const,
      difficulty: "easy" as const,
      notesDisplay: "name" as const,
      questionCount: 10 as const,
      keyboardRange: "medium" as const,
      showPiano: true,
      showIntervals: false,
      progressionStyle: "mix" as const,
      includeLongProgressions: false,
      adaptivePractice: true,
      sessionActive: false,
      ...overrides,
    },
    global: {
      plugins: [makeI18n()],
      stubs: { RangeSlider: true },
    },
  });
}

function pianoToggle(wrapper: ReturnType<typeof mountPanel>) {
  const label = wrapper
    .findAll("label")
    .find((item) => item.text().includes(zh.quiz.switches.hidePiano));
  if (!label) throw new Error("未找到关闭钢琴开关");
  return label.find('input[type="checkbox"]');
}

describe("QuizSetupPanel 关闭钢琴开关", () => {
  it("打开「关闭钢琴」时发射 update:showPiano=false", async () => {
    const wrapper = mountPanel();
    const toggle = pianoToggle(wrapper);
    expect((toggle.element as HTMLInputElement).checked).toBe(false);
    await toggle.setValue(true);
    expect(wrapper.emitted("update:showPiano")).toEqual([[false]]);
  });

  it("关闭钢琴时隐藏键盘音域设置并提示改用音级按钮", () => {
    const wrapper = mountPanel({ showPiano: false });
    expect(wrapper.text()).not.toContain(zh.quiz.keyboardRange.label);
    expect(wrapper.text()).toContain(zh.quiz.answerInput.pitchFallbackHint);
    expect((pianoToggle(wrapper).element as HTMLInputElement).checked).toBe(
      true,
    );
  });

  it("进行题模式同样显示关闭钢琴开关", () => {
    const wrapper = mountPanel({ practiceMode: "progression" });
    expect(pianoToggle(wrapper).exists()).toBe(true);
  });
});

describe("QuizSetupPanel 实时显示音程开关", () => {
  function intervalsToggle(wrapper: ReturnType<typeof mountPanel>) {
    const label = wrapper
      .findAll("label")
      .find((item) => item.text().includes(zh.quiz.switches.showIntervals));
    if (!label) throw new Error("未找到显示音程开关");
    return label.find('input[type="checkbox"]');
  }

  it("默认关闭，打开时发射 update:showIntervals=true", async () => {
    const wrapper = mountPanel();
    const toggle = intervalsToggle(wrapper);
    expect((toggle.element as HTMLInputElement).checked).toBe(false);
    await toggle.setValue(true);
    expect(wrapper.emitted("update:showIntervals")).toEqual([[true]]);
  });

  it("已开启时复选框为选中状态", () => {
    const wrapper = mountPanel({ showIntervals: true });
    expect((intervalsToggle(wrapper).element as HTMLInputElement).checked).toBe(
      true,
    );
  });
});
