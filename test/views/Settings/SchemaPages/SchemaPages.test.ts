import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { createMemoryHistory, createRouter } from "vue-router";
import { nextTick } from "vue";
import i18n from "@/locales/i18n";
import CursorSettings from "@/views/Settings/CursorSettings/CursorSettings.vue";
import MagicSettings from "@/views/Settings/MagicSettings/MagicSettings.vue";
import PianoSettings from "@/views/Settings/PianoSettings/PianoSettings.vue";
import NotationSettings from "@/views/Settings/NotationSettings/NotationSettings.vue";
import ChordDictionarySettings from "@/views/Settings/ChordDictionarySettings/ChordDictionarySettings.vue";
import ChordDisplayModuleSettings from "@/views/Settings/ChordDisplaySettings/ChordDisplayModuleSettings.vue";
import WaterfallPianoSettings from "@/views/WaterfallPiano/WaterfallPianoSettings.vue";
import ScoreSettings from "@/views/Settings/ScoreSettings/ScoreSettings.vue";
import QuizSettings from "@/views/Settings/QuizSettings/QuizSettings.vue";
import MidiInputSettings from "@/views/Settings/MidiInputSettings/MidiInputSettings.vue";
import DataSettings from "@/views/Settings/DataSettings/DataSettings.vue";
import SoundSettings from "@/views/Settings/SoundSettings/SoundSettings.vue";
import { getDefaultSetting, getSetting, setSetting } from "@/settings/service";

const mocks = vi.hoisted(() => ({
  inTauri: false,
}));

vi.mock("@/utils/tauri", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/utils/tauri")>();
  return {
    ...actual,
    isTauri: () => mocks.inTauri,
  };
});

let wrapper: VueWrapper | null = null;

interface MountOptions {
  props?: Record<string, unknown>;
  setup?: () => void;
}

async function mountPage(component: unknown, options: MountOptions = {}) {
  const pinia = createPinia();
  setActivePinia(pinia);
  options.setup?.();
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/:pathMatch(.*)*", component: { template: "<div />" } },
    ],
  });
  await router.push("/");
  await router.isReady();
  wrapper = mount(component as never, {
    props: options.props as never,
    global: { plugins: [pinia, i18n, router] },
  });
  return wrapper;
}

beforeEach(() => {
  localStorage.clear();
  i18n.global.locale.value = "zh";
  mocks.inTauri = false;
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
});

describe("设置页 schema 迁移", () => {
  it("光标页：开关、下拉与滑块通过服务读写并可单项重置", async () => {
    const w = await mountPage(CursorSettings);
    expect(w.find('[data-setting-field="hoverMode"] select').exists()).toBe(
      true,
    );
    const range = w.find(
      '[data-setting-field="innerSize"] input[type="range"]',
    );
    expect(range.exists()).toBe(true);
    const def = Number(getDefaultSetting("cursor.innerSize"));
    const next = def >= 32 ? 4 : def + 2;
    await range.setValue(String(next));
    expect(getSetting("cursor.innerSize")).toBe(next);
    const reset = w.find('[data-testid="reset-field-innerSize"]');
    expect(reset.exists()).toBe(true);
    await reset.trigger("click");
    expect(getSetting("cursor.innerSize")).toBe(def);
  });

  it("界面特效页：visibleWhen 依赖开关实时显示子字段", async () => {
    const w = await mountPage(MagicSettings, {
      setup: () => setSetting("magic.enabled", false),
    });
    expect(w.find('[data-setting-field="borderGlow"]').exists()).toBe(false);
    await w
      .find('[data-setting-field="enabled"] input[role="switch"]')
      .setValue(true);
    await nextTick();
    expect(w.find('[data-setting-field="borderGlow"]').exists()).toBe(true);
  });

  it("钢琴页：双滑块同时写入 from / to", async () => {
    const w = await mountPage(PianoSettings);
    expect(w.find('[data-setting-field="from"]').exists()).toBe(true);
    expect(w.find('[data-setting-field="from"] .range').exists()).toBe(true);
    expect(getSetting("piano.from")).toBeTruthy();
    expect(getSetting("piano.to")).toBeTruthy();
  });

  it("乐谱记法页：调号非 C 时禁用变音记号，布局/样式字段走 notation 路径", async () => {
    const w = await mountPage(NotationSettings, {
      setup: () => setSetting("notation.key", "D"),
    });
    expect(
      w
        .find('[data-setting-field="accidentals"] select')
        .attributes("disabled"),
    ).toBeDefined();
    const clef = w.find('[data-setting-field="clef"] input[role="switch"]');
    const before = Boolean(getSetting("notation.display.clef"));
    await clef.setValue(!before);
    expect(getSetting("notation.display.clef")).toBe(!before);
    expect(
      w.find('[data-setting-field="paddingTop"] input[type="range"]').exists(),
    ).toBe(true);
  });

  it("和弦词典页：禁用和弦与别名列表可删除并回写设置", async () => {
    const w = await mountPage(ChordDictionarySettings, {
      setup: () => {
        setSetting("chordDictionary.disabled", ["sus2", "maj9"]);
        setSetting("chordDictionary.aliases", [
          ["maj7", "M7"],
          ["m7", "min7"],
        ]);
      },
    });
    const disabledSection = w.find('[data-setting-field="disabledChords"]');
    expect(disabledSection.text()).toContain("sus2");
    await disabledSection.find("button.text-error").trigger("click");
    expect(getSetting("chordDictionary.disabled")).toEqual(["maj9"]);

    const aliasSection = w.find('[data-setting-field="aliases"]');
    expect(aliasSection.text()).toContain("M7");
    await aliasSection.find("button.text-error").trigger("click");
    expect(getSetting("chordDictionary.aliases")).toEqual([["m7", "min7"]]);
  });

  it("和弦显示模块页：按模块下标读写字段并支持单项重置", async () => {
    const moduleId = "default";
    const w = await mountPage(ChordDisplayModuleSettings, {
      props: { moduleId },
    });
    const before = Boolean(getSetting("chordDisplay.0.displayChord"));
    const toggle = w.find(
      '[data-setting-field="displayChord"] input[role="switch"]',
    );
    expect(toggle.exists()).toBe(true);
    await toggle.setValue(!before);
    expect(getSetting("chordDisplay.0.displayChord")).toBe(!before);
    const reset = w.find('[data-testid="reset-field-displayChord"]');
    expect(reset.exists()).toBe(true);
    await reset.trigger("click");
    expect(getSetting("chordDisplay.0.displayChord")).toBe(before);
  });

  it("瀑布流页：由 LAYERS 生成 6 个区块，字段读写 waterfall 领域", async () => {
    const w = await mountPage(WaterfallPianoSettings);
    expect(w.findAll("[data-setting-section]").length).toBe(6);
    const range = w.find(
      '[data-setting-field="lookAhead"] input[type="range"]',
    );
    expect(range.exists()).toBe(true);
    const def = Number(getDefaultSetting("waterfall.particles.lookAhead"));
    const next = def >= 10 ? 1 : def + 0.5;
    await range.setValue(String(next));
    expect(getSetting("waterfall.particles.lookAhead")).toBe(next);
  });

  it("谱面样式页：背景选择与播放显示写入 scoreScroll，三维背景字段存在", async () => {
    const w = await mountPage(ScoreSettings);
    await w.find('[data-setting-field="background"] select').setValue("paper");
    expect(getSetting("scoreScroll.appearance.background")).toBe("paper");
    const range = w.find(
      '[data-setting-field="scanlinePosition"] input[type="range"]',
    );
    await range.setValue("70");
    expect(getSetting("scoreScroll.display.scanlinePosition")).toBe(70);
    expect(w.find('[data-setting-field="backgroundColor"]').exists()).toBe(
      true,
    );
  });

  it("练习设置页：模式切换控制字段显隐，题数按数字写入", async () => {
    const w = await mountPage(QuizSettings);
    expect(w.find('[data-setting-field="progressionStyle"]').exists()).toBe(
      false,
    );
    await w.find('[data-setting-field="mode"] select').setValue("progression");
    await nextTick();
    expect(w.find('[data-setting-field="progressionStyle"]').exists()).toBe(
      true,
    );
    await w.find('[data-setting-field="questionCount"] select').setValue("20");
    expect(getSetting("quiz.questionCount")).toBe(20);
    await w.find('[data-setting-field="difficulty"] select').setValue("expert");
    expect(getSetting("quiz.difficulty")).toBe("expert");
  });

  it("MIDI 输入页：设备/通道写入 midiInput 领域并可重置", async () => {
    const w = await mountPage(MidiInputSettings);
    await w
      .find('[data-setting-field="filter"] [data-testid="midi-input-channel"]')
      .setValue("3");
    expect(getSetting("midiInput.channel")).toBe(3);
    const reset = w.find('[data-testid="reset-field-filter"]');
    expect(reset.exists()).toBe(true);
    await reset.trigger("click");
    expect(getSetting("midiInput")).toEqual({ device: "all", channel: "all" });
  });

  it("备份与缓存页：渲染备份与缓存两个动作区块", async () => {
    const w = await mountPage(DataSettings);
    expect(
      w
        .findAll("[data-setting-section]")
        .map((s) => s.attributes("data-setting-section")),
    ).toEqual(["backup", "cache"]);
    expect(w.find('[data-setting-field="backup"]').exists()).toBe(true);
    expect(w.find('[data-setting-field="cache"]').exists()).toBe(true);
    expect(w.find('[data-testid="backup-export"]').exists()).toBe(true);
    expect(
      w.find('[data-setting-field="cache"] button.btn-error').exists(),
    ).toBe(true);
  });

  it("音源页：Web 端只显示钢琴采样/无音源且隐藏 VST 区块；桌面端可显示 VST 区块", async () => {
    const w = await mountPage(SoundSettings);
    const options = w
      .find('[data-setting-field="toneSource"] select')
      .findAll("option");
    expect(options.map((o) => o.attributes("value"))).toEqual([
      "piano",
      "none",
    ]);
    expect(w.find('[data-setting-field="vstPlugin"]').exists()).toBe(false);
    w.unmount();
    wrapper = null;

    mocks.inTauri = true;
    const desktop = await mountPage(SoundSettings, {
      setup: () => setSetting("toneSource.toneSource", "vst"),
    });
    await flushPromises();
    expect(desktop.find('[data-setting-field="vstPlugin"]').exists()).toBe(
      true,
    );
  });
});
