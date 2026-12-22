import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import zh from "@/locales/zh.json";
import ProgressionTransposer from "@/views/CircleOfFifths/components/ProgressionTransposer.vue";

function makeI18n() {
  return createI18n({ legacy: false, locale: "zh", messages: { zh } });
}

function mountTransposer(sourceTonic: string | null) {
  return mount(ProgressionTransposer, {
    props: {
      sourceTonic,
      sourceMode: sourceTonic ? "major" : null,
      targetTonic: "D",
      targetMode: "major",
      accidentals: "sharp",
    },
    global: {
      plugins: [makeI18n()],
      stubs: {
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  });
}

describe("ProgressionTransposer 和弦显示", () => {
  it("移调结果通过 ChordName 渲染", () => {
    const wrapper = mountTransposer("C");
    const chords = wrapper.findAll(".text-accent");
    expect(chords.map((c) => c.text())).toEqual(["D", "Bm", "G", "A"]);
    expect(wrapper.html()).toContain("text-accent");
  });

  it("包含扩展音的结果按 ChordName 上标排版", async () => {
    const wrapper = mountTransposer("C");
    await wrapper.find("input").setValue("Cm7b5");
    const chords = wrapper.findAll(".text-accent");
    expect(chords.length).toBe(1);
    expect(chords[0].text()).toBe("Dm7♭5");
    expect(chords[0].find("sup").exists()).toBe(true);
  });
});
