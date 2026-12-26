import { beforeEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { createPinia, setActivePinia } from "pinia";
import {
  flushSettings,
  getDefaultSetting,
  getSetting,
  getSettingsDomain,
  isSettingModified,
  listSettingsDomains,
  parseSettingPath,
  resetAllSettings,
  resetSettingField,
  resetSettingsDomains,
  setSetting,
  settingsService,
} from "@/settings/service";
import {
  isSettingsDomainId,
  SETTINGS_DOMAIN_IDS,
  SETTINGS_DOMAINS,
} from "@/settings/domains";
import {
  getBackupKeys,
  getPersistenceEntry,
} from "@/helpers/persistenceRegistry";
import { useSettingsStore } from "@/stores/settings";
import { useThemeStore } from "@/stores/theme";
import { useVstStore } from "@/stores/vst";
import { useQuizSettingsStore } from "@/stores/quizSettings";
import { useWaterfallPianoStore } from "@/views/WaterfallPiano/stores/WaterfallPiano";
import { useScoreScrollStore } from "@/views/ScoreScroll/stores/ScoreScroll";
import { useScore3dStore } from "@/views/Score3D/stores/Score3D";
import { useTunerStore } from "@/views/Tuner/stores/Tuner";
import { useMetronomeStore } from "@/views/Metronome/stores/Metronome";
import { useSatbRuleProfileStore } from "@/stores/satbRuleProfile";

function parseStored<T>(key: string): T {
  return JSON.parse(localStorage.getItem(key) ?? "null") as T;
}

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe("设置领域元数据", () => {
  it("领域 id 唯一，且所有持久化键都在持久化注册表中并允许备份", () => {
    expect(new Set(SETTINGS_DOMAIN_IDS).size).toBe(SETTINGS_DOMAIN_IDS.length);
    expect(listSettingsDomains()).toBe(SETTINGS_DOMAINS);
    for (const domain of SETTINGS_DOMAINS) {
      expect(domain.storageKeys.length).toBeGreaterThan(0);
      for (const key of domain.storageKeys) {
        const entry = getPersistenceEntry(key);
        expect(entry, `${domain.id} -> ${key}`).toBeTruthy();
        expect(entry!.backup, `${domain.id} -> ${key} 应可备份`).toBe(true);
      }
      expect(getSettingsDomain(domain.id)).toBe(domain);
    }
  });

  it("覆盖全部偏好设置键，不包含运行数据键", () => {
    const domainKeys = new Set(
      SETTINGS_DOMAINS.flatMap((domain) => [...domain.storageKeys]),
    );
    // 备份注册表还包含少量运行数据（进度/路由/会话），它们不属于设置领域
    const runtimeBackupKeys = new Set([
      "chord-quiz-progress",
      "midi-jar-routes",
      "midi-jar-satb-session",
    ]);
    expect([...domainKeys].sort()).toEqual(
      getBackupKeys()
        .filter((key) => !runtimeBackupKeys.has(key))
        .sort(),
    );
    for (const runtimeKey of [
      "chord-quiz-progress",
      "midi-jar-routes",
      "midi-jar-node-positions",
      "midi-jar-viewport",
      "midi-jar-satb-session",
      "midi-jar-window-state",
      "chord-dictionary-recent",
      "waterfall-piano-recordings",
    ]) {
      expect(domainKeys.has(runtimeKey), runtimeKey).toBe(false);
    }
    expect(isSettingsDomainId("waterfall")).toBe(true);
    expect(isSettingsDomainId("progress")).toBe(false);
  });
});

describe("设置服务路径解析与读写", () => {
  it("解析 domain.field 路径，拒绝空路径和未知领域", () => {
    expect(parseSettingPath("waterfall.particles.speed")).toEqual({
      domain: "waterfall",
      subPath: "particles.speed",
    });
    expect(parseSettingPath("theme")).toEqual({ domain: "theme", subPath: "" });
    expect(() => parseSettingPath("   ")).toThrow();
    expect(() => parseSettingPath("unknown.field")).toThrow(/未知设置领域/);
  });

  it("写入、读取、判断偏离默认值与字段级重置（midi-jar-settings 切片）", () => {
    const defaultLanguage = getDefaultSetting("general.language");
    const nextLanguage = defaultLanguage === "en" ? "zh" : "en";
    expect(isSettingModified("general.language")).toBe(false);
    setSetting("general.language", nextLanguage);
    expect(getSetting("general.language")).toBe(nextLanguage);
    expect(isSettingModified("general.language")).toBe(true);
    expect(useSettingsStore().settings.general.language).toBe(nextLanguage);

    resetSettingField("general.language");
    expect(getSetting("general.language")).toBe(defaultLanguage);
    expect(isSettingModified("general.language")).toBe(false);

    // 嵌套切片字段，且只重置该字段
    setSetting("cursor.hoverMode", "cover");
    setSetting("cursor.pulseScale", 0.9);
    expect(getSetting("cursor.hoverMode")).toBe("cover");
    resetSettingField("cursor.hoverMode");
    expect(getSetting("cursor.hoverMode")).toBe(
      getDefaultSetting("cursor.hoverMode"),
    );
    expect(getSetting("cursor.pulseScale")).toBe(0.9);

    // 数组切片字段（和弦显示模块）
    setSetting("chordDisplay.0.useSustain", false);
    expect(getSetting("chordDisplay.0.useSustain")).toBe(false);
    resetSettingField("chordDisplay.0.useSustain");
    expect(getSetting("chordDisplay.0.useSustain")).toBe(true);
  });

  it("主题领域读写与重置", () => {
    expect(getSetting("theme")).toBe("light");
    setSetting("theme", "dark");
    expect(useThemeStore().currentTheme).toBe("dark");
    expect(isSettingModified("theme")).toBe(true);
    resetSettingField("theme");
    expect(getSetting("theme")).toBe("light");
  });

  it("音源领域包含 toneSource 与 soundEnabled", () => {
    expect(getSetting("toneSource")).toEqual({
      toneSource: "piano",
      soundEnabled: true,
    });
    setSetting("toneSource.toneSource", "none");
    setSetting("toneSource.soundEnabled", false);
    expect(getSetting("toneSource.toneSource")).toBe("none");
    expect(getSetting("toneSource.soundEnabled")).toBe(false);
    expect(useVstStore().toneSource).toBe("none");
    expect(useVstStore().soundEnabled).toBe(false);
    resetSettingField("toneSource");
    expect(useVstStore().toneSource).toBe("piano");
    expect(useVstStore().soundEnabled).toBe(true);

    setSetting("toneSource", { toneSource: "vst", soundEnabled: true });
    expect(getSetting("toneSource.toneSource")).toBe("vst");
    expect(() => setSetting("toneSource.unknown", 1)).toThrow();
  });

  it("VST 状态领域读写并立即落盘，重置清空路径与扫描目录", () => {
    setSetting("vst.customScanPaths", ["/plugins/a"]);
    setSetting("vst.selectedPluginPath", "/plugins/a/piano.vst3");
    expect(getSetting("vst.customScanPaths")).toEqual(["/plugins/a"]);
    expect(useVstStore().customScanPaths).toEqual(["/plugins/a"]);
    expect(
      parseStored<{ customScanPaths: string[] }>("midi-jar-vst-state"),
    ).toMatchObject({
      customScanPaths: ["/plugins/a"],
      selectedPluginPath: "/plugins/a/piano.vst3",
    });
    resetSettingsDomains(["vst"]);
    expect(getSetting("vst")).toEqual({
      selectedPluginPath: null,
      customScanPaths: [],
      scannedAt: null,
    });
    expect(() => setSetting("vst.unknown", 1)).toThrow();
  });

  it("瀑布流领域（独立 store）读写与字段重置", () => {
    expect(getSetting("waterfall.particles.lookAhead")).toBe(3);
    setSetting("waterfall.particles.lookAhead", 5.5);
    expect(getSetting("waterfall.particles.lookAhead")).toBe(5.5);
    expect(useWaterfallPianoStore().settings.particles.lookAhead).toBe(5.5);
    resetSettingField("waterfall.particles.lookAhead");
    expect(getSetting("waterfall.particles.lookAhead")).toBe(3);
  });

  it("练习设置领域（共享 store）读写并即时同步到 useChordQuiz 使用的状态", () => {
    expect(getSetting("quiz.mode")).toBe("mixed");
    setSetting("quiz.mode", "notes");
    setSetting("quiz.difficulty", "expert");
    expect(getSetting("quiz.mode")).toBe("notes");
    expect(useQuizSettingsStore().settings.mode).toBe("notes");
    expect(useQuizSettingsStore().settings.difficulty).toBe("expert");
    resetSettingsDomains(["quiz"]);
    expect(getSetting("quiz.mode")).toBe(getDefaultSetting("quiz.mode"));
    expect(useQuizSettingsStore().settings.difficulty).toBe(
      getDefaultSetting("quiz.difficulty"),
    );
  });

  it("乐谱滚动领域读写与重置", () => {
    setSetting("scoreScroll.display.showScanline", false);
    setSetting("scoreScroll.appearance.background", "paper");
    expect(useScoreScrollStore().settings.display.showScanline).toBe(false);
    expect(getSetting("scoreScroll.appearance.background")).toBe("paper");
    resetSettingField("scoreScroll.display.showScanline");
    expect(getSetting("scoreScroll.display.showScanline")).toBe(true);
    expect(getSetting("scoreScroll.appearance.background")).toBe("paper");
    resetSettingsDomains(["scoreScroll"]);
    expect(getSetting("scoreScroll")).toEqual(getDefaultSetting("scoreScroll"));
  });

  it("3D 乐谱领域（标量字段）读写、校验与重置", () => {
    expect(getDefaultSetting("score3d.backgroundColor")).toBe("#ffffff");
    setSetting("score3d.backgroundColor", "#123456");
    expect(getSetting("score3d.backgroundColor")).toBe("#123456");
    expect(useScore3dStore().backgroundColor).toBe("#123456");
    resetSettingField("score3d.backgroundColor");
    expect(getSetting("score3d.backgroundColor")).toBe("#ffffff");
    expect(() => getSetting("score3d.unknown")).toThrow();
  });

  it("调音器领域（标量字段）读写、范围钳制与重置", () => {
    expect(getSetting("tuner.a4Frequency")).toBe(440);
    setSetting("tuner.a4Frequency", 432);
    expect(getSetting("tuner.a4Frequency")).toBe(432);
    expect(useTunerStore().a4Frequency).toBe(432);
    setSetting("tuner.a4Frequency", 999);
    expect(getSetting("tuner.a4Frequency")).toBe(450);
    resetSettingField("tuner.a4Frequency");
    expect(getSetting("tuner.a4Frequency")).toBe(440);
    expect(() => setSetting("tuner.unknown", 1)).toThrow();
  });

  it("节拍器领域读写与重置", () => {
    expect(getSetting("metronome.bpm")).toBe(120);
    setSetting("metronome.bpm", 150);
    setSetting("metronome.timeSignature.numerator", 3);
    expect(useMetronomeStore().params.bpm).toBe(150);
    expect(getSetting("metronome.timeSignature.numerator")).toBe(3);
    resetSettingField("metronome.bpm");
    expect(getSetting("metronome.bpm")).toBe(120);
    expect(getSetting("metronome.timeSignature.numerator")).toBe(3);
    resetSettingsDomains(["metronome"]);
    expect(getSetting("metronome")).toEqual(getDefaultSetting("metronome"));
  });

  it("SATB 规则档案领域读写与重置", () => {
    expect(getSetting("satbProfile.shared.strictFourPartTexture")).toBe(true);
    setSetting("satbProfile.shared.strictFourPartTexture", false);
    expect(getSetting("satbProfile.shared.strictFourPartTexture")).toBe(false);
    expect(useSatbRuleProfileStore().profile.shared.strictFourPartTexture).toBe(
      false,
    );
    resetSettingField("satbProfile.shared.strictFourPartTexture");
    expect(getSetting("satbProfile.shared.strictFourPartTexture")).toBe(true);
    expect(() => setSetting("satbProfile.unknown.field", 1)).not.toThrow();
  });
});

describe("设置服务重置范围", () => {
  it("领域重置只影响指定领域", () => {
    const defaultLanguage = getDefaultSetting("general.language");
    const otherLanguage = defaultLanguage === "en" ? "zh" : "en";
    setSetting("general.language", otherLanguage);
    setSetting("theme", "dark");
    setSetting("waterfall.particles.lookAhead", 6);

    resetSettingsDomains(["theme"]);

    expect(getSetting("theme")).toBe("light");
    expect(getSetting("general.language")).toBe(otherLanguage);
    expect(getSetting("waterfall.particles.lookAhead")).toBe(6);
  });

  it("重置全部恢复全部偏好领域，但不触碰运行数据", () => {
    const defaultLanguage = getDefaultSetting("general.language");
    const otherLanguage = defaultLanguage === "en" ? "zh" : "en";
    setSetting("general.language", otherLanguage);
    setSetting("cursor.hoverMode", "cover");
    setSetting("magic.enabled", false);
    setSetting("notation.staffTranspose", 12);
    setSetting("chordDisplay.0.useSustain", false);
    setSetting("chordDictionary.disabled", ["maj7"]);
    setSetting("piano.showNoteNames", true);
    setSetting("theme", "dark");
    setSetting("toneSource.toneSource", "none");
    setSetting("toneSource.soundEnabled", false);
    setSetting("vst.customScanPaths", ["/scan"]);
    setSetting("vst.selectedPluginPath", "/scan/a.vst3");
    setSetting("waterfall.particles.lookAhead", 8);
    setSetting("quiz.mode", "notes");
    setSetting("scoreScroll.display.showScanline", false);
    setSetting("score3d.backgroundColor", "#000000");
    setSetting("tuner.a4Frequency", 432);
    setSetting("metronome.bpm", 170);
    setSetting("satbProfile.shared.strictFourPartTexture", false);

    // 运行数据：重置全部不应改动它们
    const runtimeEntries: Record<string, string> = {
      "chord-quiz-progress": JSON.stringify({ v: 1, data: { keep: true } }),
      "midi-jar-routes": JSON.stringify([{ keep: true }]),
      "midi-jar-node-positions": JSON.stringify({ a: { x: 1, y: 2 } }),
      "midi-jar-viewport": JSON.stringify({ x: 10, y: 20, zoom: 1 }),
      "midi-jar-satb-session": JSON.stringify({ v: 1, data: { keep: true } }),
      "midi-jar-window-state": JSON.stringify({ width: 1200 }),
    };
    for (const [key, value] of Object.entries(runtimeEntries)) {
      localStorage.setItem(key, value);
    }

    resetAllSettings();

    expect(getSetting("general.language")).toBe(defaultLanguage);
    expect(getSetting("cursor.hoverMode")).toBe(
      getDefaultSetting("cursor.hoverMode"),
    );
    expect(getSetting("magic.enabled")).toBe(true);
    expect(getSetting("notation.staffTranspose")).toBe(
      getDefaultSetting("notation.staffTranspose"),
    );
    expect(getSetting("chordDisplay.0.useSustain")).toBe(true);
    expect(getSetting("chordDictionary.disabled")).toEqual([]);
    expect(getSetting("piano.showNoteNames")).toBe(false);
    expect(getSetting("theme")).toBe("light");
    expect(getSetting("toneSource")).toEqual({
      toneSource: "piano",
      soundEnabled: true,
    });
    expect(getSetting("vst")).toEqual({
      selectedPluginPath: null,
      customScanPaths: [],
      scannedAt: null,
    });
    expect(getSetting("waterfall.particles.lookAhead")).toBe(3);
    expect(getSetting("quiz.mode")).toBe(getDefaultSetting("quiz.mode"));
    expect(getSetting("scoreScroll.display.showScanline")).toBe(true);
    expect(getSetting("score3d.backgroundColor")).toBe("#ffffff");
    expect(getSetting("tuner.a4Frequency")).toBe(440);
    expect(getSetting("metronome.bpm")).toBe(120);
    expect(getSetting("satbProfile.shared.strictFourPartTexture")).toBe(true);

    for (const [key, value] of Object.entries(runtimeEntries)) {
      expect(localStorage.getItem(key), key).toBe(value);
    }
  });

  it("写入与重置走原持久化键，可被 flush 立即落盘", async () => {
    const defaultLanguage = getDefaultSetting("general.language");
    const otherLanguage = defaultLanguage === "en" ? "zh" : "en";
    settingsService.set("general.language", otherLanguage);
    settingsService.set("waterfall.particles.lookAhead", 7);
    settingsService.set("quiz.mode", "progression");
    settingsService.set("theme", "dark");
    await nextTick();
    flushSettings();

    expect(
      parseStored<{ v: number; data: { general: { language: string } } }>(
        "midi-jar-settings",
      ).data.general.language,
    ).toBe(otherLanguage);
    expect(
      parseStored<{ v: number; data: { particles: { lookAhead: number } } }>(
        "waterfall-piano-settings",
      ).data.particles.lookAhead,
    ).toBe(7);
    expect(
      parseStored<{ v: number; data: { mode: string } }>("chord-quiz-settings")
        .data.mode,
    ).toBe("progression");
    expect(parseStored<string>("midi-jar-theme")).toBe("dark");

    settingsService.resetAll();
    await nextTick();
    flushSettings();
    expect(
      parseStored<{ v: number; data: { general: { language: string } } }>(
        "midi-jar-settings",
      ).data.general.language,
    ).toBe(defaultLanguage);
    expect(parseStored<string>("midi-jar-theme")).toBe("light");
    expect(settingsService.listDomains()).toBe(SETTINGS_DOMAINS);
  });
});
