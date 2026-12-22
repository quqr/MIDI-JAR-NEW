import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { Chord } from "tonal";
import i18n from "@/locales/i18n";
import ChordSearchOption from "@/views/ChordDictionary/ChordSearch/ChordSearchOption.vue";

describe("ChordSearchOption 交互", () => {
  it("mouseenter 显式 emit hover，供父级更新 activeIndex", async () => {
    const wrapper = mount(ChordSearchOption, {
      props: { chord: Chord.get("Cmaj7"), active: false },
      global: { plugins: [i18n] },
    });
    await wrapper.trigger("mouseenter");
    expect(wrapper.emitted("hover")).toHaveLength(1);
  });

  it("点击 emit select 并携带解析出的和弦名", async () => {
    const wrapper = mount(ChordSearchOption, {
      props: { chord: Chord.get("Cmaj7"), active: true },
      global: { plugins: [i18n] },
    });
    expect(wrapper.attributes("data-active")).toBe("");
    await wrapper.trigger("click");
    const events = wrapper.emitted("select") as string[][];
    expect(events[0]![0]).toContain("Cmaj7");
  });
});
