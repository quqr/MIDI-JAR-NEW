import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import zh from "@/locales/zh.json";
import ChordDetail from "@/views/ChordDictionary/Detail/ChordDetail.vue";

const detailState = vi.hoisted(() => ({ symbol: "C#m7b5" }));

vi.mock(
  "@/views/ChordDictionary/Detail/composables/useChordDetail",
  async () => {
    const { computed, ref } = await import("vue");
    const { Chord } = await import("tonal");
    const { default: messages } = await import("@/locales/zh.json");
    const translate = (key: string): string => {
      const value = key
        .split(".")
        .reduce<unknown>(
          (obj, part) => (obj as Record<string, unknown> | undefined)?.[part],
          messages,
        );
      return typeof value === "string" ? value : key;
    };
    return {
      useChordDetail: () => ({
        detailRef: ref<HTMLElement | null>(null),
        chordName: computed(() => detailState.symbol),
        chord: computed(() => {
          const chord = Chord.get(detailState.symbol);
          return chord.empty ? null : chord;
        }),
        isDisabled: ref(false),
        disableUpdate: computed(() => false),
        t: translate,
        midi: computed(() => [60, 63, 66, 69]),
        midiNotes: ref([]),
        playedMidiNotes: ref([]),
        sustainedMidiNotes: ref([]),
        keyboardSettings: computed(() => ({})),
        toggleDisabled: vi.fn(),
        chordPlayMode: ref("block"),
        isPlayingChord: ref(false),
        playChord: vi.fn(),
        stopChord: vi.fn(),
        soundEnabled: ref(true),
      }),
    };
  },
);

async function setup() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/chord-dictionary/:chord?", component: { template: "<div />" } },
      { path: "/chord-quiz", component: { template: "<div />" } },
    ],
  });
  await router.push("/");
  await router.isReady();
  const wrapper = mount(ChordDetail, {
    global: {
      plugins: [router],
      stubs: {
        ChordName: true,
        PianoKeyboard: true,
        EmptyChordDetail: true,
        ChordIntervalsTable: true,
        ChordNotesDisplay: true,
        ChordAliases: true,
        ChordAlternatives: true,
        ChordInversions: true,
        ChordRelated: true,
      },
    },
  });
  return { router, wrapper };
}

beforeEach(() => {
  detailState.symbol = "C#m7b5";
});

describe("ChordDetail 专项练习入口", () => {
  it("目录内和弦跳转到单和弦练习", async () => {
    const { router, wrapper } = await setup();
    const practice = wrapper.find('[data-testid="chord-practice"]');
    expect(practice.exists()).toBe(true);
    expect(practice.element.tagName).toBe("A");
    expect(practice.text()).toContain(zh.chordDictionary.practiceChord);
    expect(practice.attributes("href")).toBe(
      router.resolve({ path: "/chord-quiz", query: { chord: "C#m7b5" } }).href,
    );
  });

  it("目录外和弦禁用专项练习并说明原因", async () => {
    detailState.symbol = "Cmaj7#11";
    const { wrapper } = await setup();
    const practice = wrapper.find('[data-testid="chord-practice"]');
    expect(practice.exists()).toBe(true);
    expect(practice.element.tagName).toBe("BUTTON");
    expect(practice.attributes("disabled")).toBeDefined();
    expect(practice.attributes("title")).toBe(
      zh.chordDictionary.practiceChordUnsupported,
    );
  });
});
