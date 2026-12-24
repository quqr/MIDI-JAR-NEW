import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { Chord } from "tonal";
import i18n from "@/locales/i18n";
import zh from "@/locales/zh.json";
import ChordDisplay from "@/views/ChordDisplay/ChordDisplay.vue";

const chordState = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("@/composables/", async () => {
  const { ref } = await import("vue");
  return {
    useNotes: () => ({
      midiNotes: ref([]),
      pitchClasses: ref([]),
      sustainedMidiNotes: ref([]),
      playedMidiNotes: ref([]),
      clickedMidiNotes: ref([]),
      chords: ref(chordState.current ? [chordState.current] : []),
      keySignature: ref({ notes: [] }),
      toggleNote: vi.fn(),
      clearClickedNotes: vi.fn(),
    }),
  };
});

vi.mock("@/composables/useVstAudio", () => ({
  useVstAudio: () => ({
    noteOn: vi.fn(),
    noteOff: vi.fn(),
    stopAllNotes: vi.fn(),
    playNote: vi.fn(),
  }),
}));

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
  const pinia = createPinia();
  setActivePinia(pinia);
  const wrapper = mount(ChordDisplay, {
    props: { moduleId: "test" },
    global: {
      plugins: [pinia, i18n, router],
      stubs: {
        ChordNameLink: true,
        PianoKeyboard: true,
        Notation: true,
        ChordIntervals: true,
        SettingsButton: true,
        SettingsDrawer: true,
        ChordDisplayModuleSettings: true,
      },
    },
  });
  return { router, wrapper };
}

beforeEach(() => {
  i18n.global.locale.value = "zh";
  chordState.current = null;
});

describe("ChordDisplay 和弦操作入口", () => {
  it("检测到目录内和弦时提供查看详情与专项练习链接", async () => {
    chordState.current = Chord.get("C#m7b5");
    const { router, wrapper } = await setup();

    const detail = wrapper.find('[data-testid="chord-view-detail"]');
    expect(detail.exists()).toBe(true);
    expect(detail.text()).toContain(zh.chordDisplay.viewDetail);
    expect(detail.attributes("href")).toBe(
      router.resolve(`/chord-dictionary/${encodeURIComponent("C#m7b5")}`).href,
    );

    const practice = wrapper.find('[data-testid="chord-practice"]');
    expect(practice.exists()).toBe(true);
    expect(practice.element.tagName).toBe("A");
    expect(practice.text()).toContain(zh.chordDisplay.practiceChord);
    expect(practice.attributes("href")).toBe(
      router.resolve({ path: "/chord-quiz", query: { chord: "C#m7b5" } }).href,
    );
  });

  it("目录外和弦禁用专项练习但保留查看详情", async () => {
    chordState.current = Chord.get("Cmaj7#11");
    const { wrapper } = await setup();

    expect(wrapper.find('[data-testid="chord-view-detail"]').exists()).toBe(
      true,
    );
    const practice = wrapper.find('[data-testid="chord-practice"]');
    expect(practice.exists()).toBe(true);
    expect(practice.element.tagName).toBe("BUTTON");
    expect(practice.attributes("disabled")).toBeDefined();
    expect(practice.attributes("title")).toBe(
      zh.chordDisplay.practiceUnsupported,
    );
  });

  it("没有检测到和弦时不显示操作组", async () => {
    const { wrapper } = await setup();
    expect(wrapper.find('[data-testid="chord-view-detail"]').exists()).toBe(
      false,
    );
    expect(wrapper.find('[data-testid="chord-practice"]').exists()).toBe(false);
  });
});
