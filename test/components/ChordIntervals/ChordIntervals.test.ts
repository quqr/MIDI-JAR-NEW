import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import ChordIntervals from "@/components/ChordIntervals/ChordIntervals.vue";

function makeI18n() {
  return createI18n({ legacy: false, locale: "zh", messages: { zh } });
}

function mountIntervals(props: Record<string, unknown>) {
  return mount(ChordIntervals, {
    props: { intervals: ["1P", "3M", "5P"], ...props },
    global: { plugins: [makeI18n()] },
  });
}

describe("ChordIntervals", () => {
  it("默认目标高亮沿用 info，并显示 ♭ / ♯ 音程标签", () => {
    const wrapper = mountIntervals({ targets: ["1P", "3M", "5P"] });
    const cards = wrapper.findAll(".card");
    expect(cards.map((c) => c.text())).toContain("♭2");
    expect(cards[0].classes()).toContain("bg-info");
    expect(cards[7].classes()).toContain("bg-info");
    expect(cards[1].classes()).toContain("bg-base-200");
  });

  it("targetsTone=warning 时仅漏选目标标黄，已选音程保持 info", () => {
    const wrapper = mountIntervals({
      intervals: ["1P", "2M"],
      targets: ["1P", "3M", "5P"],
      targetsTone: "warning",
    });
    const cards = wrapper.findAll(".card");
    expect(cards[0].classes()).toContain("bg-info");
    expect(cards[2].classes()).toContain("bg-info");
    expect(cards[4].classes()).toContain("bg-warning/15");
    expect(cards[7].classes()).toContain("bg-warning/15");
  });

  it("activeTone=primary 时已选音程改用主题色", () => {
    const wrapper = mountIntervals({
      intervals: ["1P", "3M"],
      activeTone: "primary",
    });
    const cards = wrapper.findAll(".card");
    expect(cards[0].classes()).toContain("bg-primary");
    expect(cards[2].classes()).not.toContain("bg-info");
  });

  it("states 按对错三色标出选对 / 多选 / 漏选，未涉及保持中性", () => {
    const states: Array<"hit" | "extra" | "missing" | null> = Array.from(
      { length: 12 },
      () => null,
    );
    states[0] = "hit";
    states[2] = "extra";
    states[4] = "missing";
    states[7] = "missing";
    const wrapper = mountIntervals({ states });
    const cards = wrapper.findAll(".card");
    expect(cards[0].attributes("data-state")).toBe("hit");
    expect(cards[0].classes()).toContain("bg-success");
    expect(cards[2].attributes("data-state")).toBe("extra");
    expect(cards[2].classes()).toContain("bg-error");
    expect(cards[2].classes()).toContain("line-through");
    expect(cards[4].attributes("data-state")).toBe("missing");
    expect(cards[4].classes()).toContain("bg-warning");
    expect(cards[7].attributes("data-state")).toBe("missing");
    expect(cards[1].attributes("data-state")).toBe("idle");
    expect(cards[1].classes()).toContain("bg-base-200");
    expect(cards[1].classes()).not.toContain("bg-success");
  });
});
