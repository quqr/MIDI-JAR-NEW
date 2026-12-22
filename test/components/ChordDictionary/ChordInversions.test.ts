import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import ChordInversions from "@/views/ChordDictionary/Detail/components/ChordInversions.vue";

vi.mock("@/views/ChordDictionary/Detail/composables/useChordDetail", () => ({
  useChordDetailContext: () => ({
    t: (key: string) => key,
    chord: {
      intervals: ["1P", "3M", "5P"],
      notes: ["Bb", "D", "F"],
      tonic: "Bb",
      aliases: ["maj7"],
    },
    keySignature: { notes: [] },
    staffClef: "treble",
    staffTranspose: 0,
    notationDisplay: {},
    keyboardSettings: {},
    goToChordDetail: vi.fn(),
    getSlashChord: (index: number) => ({
      symbol: `${["Bb", "D", "F"][index]}maj7`,
      tonic: ["Bb", "D", "F"][index],
      root: ["Bb", "D", "F"][index],
      rootDegree: index,
      intervals: ["1P", "3M", "5P"],
      notes: ["Bb", "D", "F"],
      aliases: ["maj7"],
    }),
    getInterval: (index: number) => ["1P", "3M", "5P"][index],
    getInversionMidi: () => [58, 62, 65],
    getAltChord: (index: number) =>
      index === 1
        ? {
            symbol: "Bbm7b5",
            tonic: "Bb",
            aliases: ["m7b5"],
            intervals: ["1P", "3M", "5P", "7M"],
            notes: ["Bb", "D", "F", "A"],
          }
        : undefined,
  }),
}));

describe("ChordInversions 转位和弦显示", () => {
  it("「见」链接通过 ChordName 渲染替代和弦名", () => {
    const wrapper = mount(ChordInversions, {
      global: {
        stubs: { PianoKeyboard: true, Notation: true },
      },
    });
    const link = wrapper.find("a");
    expect(link.exists()).toBe(true);
    expect(link.find(".text-accent").exists()).toBe(true);
    expect(link.text()).toBe("B♭m7♭5");
    expect(link.find("sup").exists()).toBe(true);
  });
});
