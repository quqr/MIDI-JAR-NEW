import { describe, expect, it, vi, beforeEach } from "vitest";
import { defineComponent, h } from "vue";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createI18n } from "vue-i18n";
import type { ConstructionQuestion } from "@/types";

/**
 * 用桩替换 pixi 键盘：jsdom 没有 WebGL，真实组件在这里无法初始化。
 * 桩只负责触发 noteClick，交互逻辑仍走被测组件的真实代码。
 */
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

const { default: ConstructionAnswer } =
  await import("@/views/ChordQuiz/components/ConstructionAnswer.vue");

const QUESTION: ConstructionQuestion = {
  kind: "construction",
  id: 0,
  symbol: "C",
  root: "C",
  chordType: "M",
  chordNotes: ["C", "E", "G"],
  targetPitchClasses: [0, 4, 7],
  playMidi: [60, 64, 67],
};

const i18n = createI18n({
  legacy: false,
  locale: "zh",
  messages: { zh: {} },
  missingWarn: false,
  fallbackWarn: false,
});

function mountAnswer(overrides: Record<string, unknown> = {}) {
  return mount(ConstructionAnswer, {
    props: {
      question: QUESTION,
      keyboardRange: "medium",
      answered: false,
      result: null,
      soundEnabled: false,
      soundReady: false,
      ...overrides,
    },
    global: { plugins: [i18n] },
  });
}

beforeEach(() => {
  setActivePinia(createPinia());
});

describe("ConstructionAnswer", () => {
  it("漏一个音：提交后报出漏音且得分为 2/3", async () => {
    const wrapper = mountAnswer();
    await wrapper.find(".note-60").trigger("click");
    await wrapper.find(".note-64").trigger("click");
    await wrapper.find("button.btn-primary").trigger("click");

    const submitted = wrapper.emitted("submit")?.[0]?.[0] as {
      points: number;
      exact: boolean;
      chordsTotal: number;
    };
    expect(submitted).toBeDefined();
    expect(submitted.exact).toBe(false);
    expect(submitted.points).toBe(0.67);
    expect(submitted.chordsTotal).toBe(1);
    expect(wrapper.text()).toContain("G");
  });

  it("全对：得分为 1 且标记 exact", async () => {
    const wrapper = mountAnswer();
    for (const midi of [60, 64, 67]) {
      await wrapper.find(`.note-${midi}`).trigger("click");
    }
    await wrapper.find("button.btn-primary").trigger("click");
    const submitted = wrapper.emitted("submit")?.[0]?.[0] as {
      points: number;
      exact: boolean;
    };
    expect(submitted.exact).toBe(true);
    expect(submitted.points).toBe(1);
  });

  it("点错音保留在选中集里并计一次错点", async () => {
    const wrapper = mountAnswer();
    await wrapper.find(".note-60").trigger("click");
    await wrapper.find(".note-64").trigger("click");
    await wrapper.find(".note-67").trigger("click");
    await wrapper.find(".note-71").trigger("click"); // B，不属于 C
    await wrapper.find("button.btn-primary").trigger("click");

    const submitted = wrapper.emitted("submit")?.[0]?.[0] as {
      points: number;
      exact: boolean;
      wrongClicks: number;
      selectedPitchClasses: number[];
    };
    expect(submitted.wrongClicks).toBe(1);
    expect(submitted.exact).toBe(false);
    expect(submitted.selectedPitchClasses).toContain(11);
    // 1 - 0.25(多余) - 0.15(错点)
    expect(submitted.points).toBe(0.6);
  });

  it("再点一次同一个键可取消选择", async () => {
    const wrapper = mountAnswer();
    await wrapper.find(".note-60").trigger("click");
    await wrapper.find(".note-60").trigger("click");
    const submitBtn = wrapper.find("button.btn-primary");
    expect(submitBtn.attributes("disabled")).toBeDefined();
  });

  it("已作答时禁用点击与提交按钮", () => {
    const wrapper = mountAnswer({
      answered: true,
      result: {
        points: 1,
        exact: true,
        wrongClicks: 0,
        hintPlays: 0,
        chordsTotal: 1,
        chordsExact: 1,
        selectedPitchClasses: [0, 4, 7],
      },
    });
    const note = wrapper.find(".note-60");
    expect(note.attributes("disabled")).toBeDefined();
  });
});
