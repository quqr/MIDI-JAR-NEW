import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import QuizOverview from "@/views/ChordQuiz/components/QuizOverview.vue";

function makeI18n() {
  return createI18n({ legacy: false, locale: "zh", messages: { zh } });
}

const mastery = {
  notes: { total: 10, comfortable: 2, mastered: 1 },
  omit: { total: 10, comfortable: 1, mastered: 0 },
  avoid: { total: 10, comfortable: 0, mastered: 0 },
};

describe("QuizOverview 薄弱项显示", () => {
  it("notes 用 ChordName 显示和弦名，omit/avoid 显示中文类型名", () => {
    const wrapper = mount(QuizOverview, {
      props: {
        mastery,
        graduation: null,
        hasProgress: true,
        weakest: [
          {
            drill: "notes",
            conceptKey: "B:mMaj7",
            label: "B:mMaj7",
            root: "B",
            chordType: "mMaj7",
            box: 0,
            attempts: 3,
            exacts: 1,
          },
          {
            drill: "omit",
            conceptKey: "omit:mMaj7",
            label: "mMaj7",
            root: "",
            chordType: "mMaj7",
            box: 0,
            attempts: 2,
            exacts: 1,
          },
        ],
      },
      global: { plugins: [makeI18n()] },
    });
    expect(wrapper.find(".text-accent").text()).toBe("BmMaj7");
    expect(wrapper.text()).toContain(zh.quiz.catalog.minorMajor7);
    expect(wrapper.text()).not.toContain("B:mMaj7");
  });
});
