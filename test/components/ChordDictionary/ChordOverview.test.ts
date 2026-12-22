import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import ChordOverview from "@/views/ChordDictionary/Detail/ChordOverview.vue";

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function makeI18n() {
  return createI18n({ legacy: false, locale: "zh", messages: { zh } });
}

describe("ChordOverview 常用和弦显示", () => {
  it("所有常用和弦卡片都通过 ChordName 渲染，不再输出纯文本", () => {
    const wrapper = mount(ChordOverview, {
      global: { plugins: [makeI18n()] },
    });
    const cards = wrapper.findAll(".chord-card");
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => card.find(".text-accent").exists())).toBe(
      true,
    );
    const first = cards[0];
    expect(first.text()).toContain("C");
    const altered = cards.find(
      (card) => card.find(".text-accent").text() === "Cm7♭5",
    );
    expect(altered).toBeDefined();
    expect(altered!.text()).toContain("♭");
    expect(altered!.find("sup").exists()).toBe(true);
    expect(wrapper.html()).not.toContain(">Cm7b5<");
  });
});
