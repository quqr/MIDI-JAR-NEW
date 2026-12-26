import { flushAllPersisted } from "@/helpers/persist";
import { deepClone, setValueByPath } from "@/helpers/object";
import { defaultSettings } from "@/types";
import { useSettingsStore } from "@/stores/settings";
import { useThemeStore } from "@/stores/theme";
import { useVstStore } from "@/stores/vst";
import { useMidiInputFilterStore } from "@/stores/midiInputFilter";
import type { MidiInputFilter } from "@/stores/midiInputFilter";
import { useQuizSettingsStore } from "@/stores/quizSettings";
import { useSatbRuleProfileStore } from "@/stores/satbRuleProfile";
import {
  createDefaultQuizSettings,
  sanitizeQuizSettings,
} from "@/utils/chordQuiz/settings";
import { useWaterfallPianoStore } from "@/views/WaterfallPiano/stores/WaterfallPiano";
import { defaultWaterfallSettings } from "@/views/WaterfallPiano/constants";
import type { WaterfallPianoSettings } from "@/views/WaterfallPiano/types";
import { useScoreScrollStore } from "@/views/ScoreScroll/stores/ScoreScroll";
import { defaultScoreScrollSettings } from "@/views/ScoreScroll/constants";
import type { ScoreScrollSettings } from "@/views/ScoreScroll/types";
import { useScore3dStore } from "@/views/Score3D/stores/Score3D";
import { DEFAULT_BACKGROUND } from "@/views/Score3D/constants";
import { useTunerStore } from "@/views/Tuner/stores/Tuner";
import { A4_DEFAULT } from "@/views/Tuner/types";
import { clampA4 } from "@/views/Tuner/utils/pitchMath";
import { useMetronomeStore } from "@/views/Metronome/stores/Metronome";
import { DEFAULT_PARAMS } from "@/views/Metronome/types";
import type { MetronomeParams } from "@/views/Metronome/types";
import {
  createDefaultRuleProfile,
  type RuleProfile,
} from "@/domain/satb/model/ruleProfile";
import {
  getSettingsDomainDefinition,
  isSettingsDomainId,
  isSettingsSliceDomainId,
  SETTINGS_DOMAIN_IDS,
  SETTINGS_DOMAINS,
  type SettingsDomainDefinition,
  type SettingsDomainId,
  type SettingsSliceDomainId,
} from "./domains";

/**
 * 统一设置服务（阶段 1）。
 *
 * - 领域覆盖所有用户偏好设置（含 theme / toneSource / vst / waterfall / quiz /
 *   scoreScroll / score3d / tuner / metronome / satbProfile），
 *   但底层持久化键保持原样：store 与 `createPersisted` 仍是唯一读写通道。
 * - 运行数据（学习进度、路由图、SATB 会话、窗口状态、缓存）不在领域内，
 *   `resetAllSettings()` 不会触碰它们。
 * - 对外提供字段级 / 领域级 / 全部重置与读写；阶段 2 起的页面渲染器只通过本服务读写。
 */

export interface SettingsDomainAdapter {
  readonly id: SettingsDomainId;
  getValue(subPath: string): unknown;
  setValue(subPath: string, value: unknown): void;
  getDefault(subPath: string): unknown;
  reset(): void;
}

/** 克隆普通数据；避免直接对 Pinia 响应式代理使用 structuredClone */
function cloneValue<T>(value: T): T {
  if (value === null || value === undefined || typeof value !== "object") {
    return value;
  }
  try {
    return JSON.parse(JSON.stringify(value)) as T;
  } catch {
    return deepClone(value);
  }
}

function readPath(root: unknown, subPath: string): unknown {
  if (!subPath) return cloneValue(root);
  let current: unknown = root;
  for (const segment of subPath.split(".")) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[segment];
  }
  return cloneValue(current);
}

function writePath(
  root: Record<string, unknown>,
  subPath: string,
  value: unknown,
): void {
  setValueByPath(root, subPath, cloneValue(value));
}

function defaultSliceValue(
  id: SettingsSliceDomainId,
  subPath: string,
): unknown {
  if (id === "chordDisplay") {
    const match = /^\d+\.(.+)$/.exec(subPath);
    if (match) return readPath(defaultSettings.chordDisplay[0], match[1]);
  }
  return readPath(defaultSettings[id] as unknown, subPath);
}

function createSettingsSliceAdapter(
  id: SettingsSliceDomainId,
): SettingsDomainAdapter {
  return {
    id,
    getValue(subPath) {
      const slice = useSettingsStore().settings[id] as unknown;
      const value = readPath(slice, subPath);
      return value === undefined ? defaultSliceValue(id, subPath) : value;
    },
    setValue(subPath, value) {
      const store = useSettingsStore();
      const path = subPath ? `${id}.${subPath}` : id;
      store.updateSetting(path, cloneValue(value));
    },
    getDefault(subPath) {
      return defaultSliceValue(id, subPath);
    },
    reset() {
      void useSettingsStore().resetSetting(id);
    },
  };
}

function createWaterfallAdapter(): SettingsDomainAdapter {
  return {
    id: "waterfall",
    getValue(subPath) {
      return readPath(useWaterfallPianoStore().settings, subPath);
    },
    setValue(subPath, value) {
      const store = useWaterfallPianoStore();
      if (!subPath) {
        store.settings = cloneValue(value) as WaterfallPianoSettings;
        return;
      }
      const next = cloneValue(store.settings) as unknown as Record<
        string,
        unknown
      >;
      writePath(next, subPath, value);
      store.settings = next as unknown as WaterfallPianoSettings;
    },
    getDefault(subPath) {
      return readPath(defaultWaterfallSettings, subPath);
    },
    reset() {
      useWaterfallPianoStore().resetSettings();
    },
  };
}

function createScoreScrollAdapter(): SettingsDomainAdapter {
  return {
    id: "scoreScroll",
    getValue(subPath) {
      return readPath(useScoreScrollStore().settings, subPath);
    },
    setValue(subPath, value) {
      const store = useScoreScrollStore();
      if (!subPath) {
        store.settings = cloneValue(value) as ScoreScrollSettings;
        return;
      }
      const next = cloneValue(store.settings) as unknown as Record<
        string,
        unknown
      >;
      writePath(next, subPath, value);
      store.settings = next as unknown as ScoreScrollSettings;
    },
    getDefault(subPath) {
      return readPath(defaultScoreScrollSettings, subPath);
    },
    reset() {
      useScoreScrollStore().resetSettings();
    },
  };
}

function createQuizAdapter(): SettingsDomainAdapter {
  return {
    id: "quiz",
    getValue(subPath) {
      return readPath(useQuizSettingsStore().settings, subPath);
    },
    setValue(subPath, value) {
      const store = useQuizSettingsStore();
      if (!subPath) {
        store.replace(sanitizeQuizSettings(value));
        return;
      }
      const next = cloneValue(store.settings) as unknown as Record<
        string,
        unknown
      >;
      writePath(next, subPath, value);
      store.replace(sanitizeQuizSettings(next));
    },
    getDefault(subPath) {
      return readPath(createDefaultQuizSettings(), subPath);
    },
    reset() {
      useQuizSettingsStore().reset();
    },
  };
}

function createToneSourceAdapter(): SettingsDomainAdapter {
  const defaults = { toneSource: "piano", soundEnabled: true } as const;
  function read() {
    const store = useVstStore();
    return {
      toneSource: store.toneSource,
      soundEnabled: store.soundEnabled,
    };
  }
  return {
    id: "toneSource",
    getValue(subPath) {
      return readPath(read(), subPath);
    },
    setValue(subPath, value) {
      const store = useVstStore();
      if (!subPath) {
        const patch = (value ?? {}) as Partial<{
          toneSource: typeof store.toneSource;
          soundEnabled: boolean;
        }>;
        if (typeof patch.toneSource === "string") {
          void store.setToneSource(patch.toneSource);
        }
        if (typeof patch.soundEnabled === "boolean") {
          store.soundEnabled = patch.soundEnabled;
        }
        return;
      }
      if (subPath === "toneSource") {
        void store.setToneSource(value as typeof store.toneSource);
        return;
      }
      if (subPath === "soundEnabled") {
        store.soundEnabled = Boolean(value);
        return;
      }
      throw new Error(`设置领域 "toneSource" 不支持字段: ${subPath}`);
    },
    getDefault(subPath) {
      return readPath(defaults, subPath);
    },
    reset() {
      const store = useVstStore();
      void store.setToneSource(defaults.toneSource);
      store.soundEnabled = true;
    },
  };
}

function createVstAdapter(): SettingsDomainAdapter {
  const defaults = {
    selectedPluginPath: null as string | null,
    customScanPaths: [] as string[],
    scannedAt: null as number | null,
  };
  function read() {
    const store = useVstStore();
    return {
      selectedPluginPath: store.selectedPluginPath,
      customScanPaths: [...store.customScanPaths],
      scannedAt: store.scannedAt,
    };
  }
  return {
    id: "vst",
    getValue(subPath) {
      return readPath(read(), subPath);
    },
    setValue(subPath, value) {
      const store = useVstStore();
      if (!subPath) {
        const patch = (value ?? {}) as Partial<typeof defaults>;
        store.updatePersistedState({
          selectedPluginPath: patch.selectedPluginPath ?? null,
          customScanPaths: Array.isArray(patch.customScanPaths)
            ? [...patch.customScanPaths]
            : [],
          scannedAt:
            typeof patch.scannedAt === "number" ? patch.scannedAt : null,
        });
        return;
      }
      if (subPath === "selectedPluginPath") {
        store.updatePersistedState({
          selectedPluginPath: (value as string | null) ?? null,
        });
        return;
      }
      if (subPath === "customScanPaths") {
        store.updatePersistedState({
          customScanPaths: Array.isArray(value) ? [...(value as string[])] : [],
        });
        return;
      }
      if (subPath === "scannedAt") {
        store.updatePersistedState({
          scannedAt: typeof value === "number" ? value : null,
        });
        return;
      }
      throw new Error(`设置领域 "vst" 不支持字段: ${subPath}`);
    },
    getDefault(subPath) {
      return readPath(defaults, subPath);
    },
    reset() {
      useVstStore().resetPersistedState();
    },
  };
}

function createMidiInputAdapter(): SettingsDomainAdapter {
  const defaults: MidiInputFilter = { device: "all", channel: "all" };
  return {
    id: "midiInput",
    getValue(subPath) {
      return readPath(useMidiInputFilterStore().filter, subPath);
    },
    setValue(subPath, value) {
      const store = useMidiInputFilterStore();
      if (!subPath) {
        const patch = (value ?? {}) as Partial<MidiInputFilter>;
        store.setDevice(
          typeof patch.device === "string" ? patch.device : "all",
        );
        store.setChannel(patch.channel ?? "all");
        return;
      }
      if (subPath === "device") {
        store.setDevice(String(value ?? "all"));
        return;
      }
      if (subPath === "channel") {
        store.setChannel((value ?? "all") as MidiInputFilter["channel"]);
        return;
      }
      throw new Error(`设置领域 "midiInput" 不支持字段: ${subPath}`);
    },
    getDefault(subPath) {
      return readPath(defaults, subPath);
    },
    reset() {
      useMidiInputFilterStore().reset();
    },
  };
}

function createScore3dAdapter(): SettingsDomainAdapter {
  const read = () => useScore3dStore().backgroundColor;
  return {
    id: "score3d",
    getValue(subPath) {
      if (!subPath || subPath === "backgroundColor") return read();
      throw new Error(`设置领域 "score3d" 不支持字段: ${subPath}`);
    },
    setValue(subPath, value) {
      if (!subPath || subPath === "backgroundColor") {
        useScore3dStore().setBackgroundColor(String(value));
        return;
      }
      throw new Error(`设置领域 "score3d" 不支持字段: ${subPath}`);
    },
    getDefault(subPath) {
      if (!subPath || subPath === "backgroundColor") return DEFAULT_BACKGROUND;
      throw new Error(`设置领域 "score3d" 不支持字段: ${subPath}`);
    },
    reset() {
      useScore3dStore().setBackgroundColor(DEFAULT_BACKGROUND);
    },
  };
}

function createTunerAdapter(): SettingsDomainAdapter {
  return {
    id: "tuner",
    getValue(subPath) {
      if (!subPath || subPath === "a4Frequency") {
        return useTunerStore().a4Frequency;
      }
      throw new Error(`设置领域 "tuner" 不支持字段: ${subPath}`);
    },
    setValue(subPath, value) {
      if (!subPath || subPath === "a4Frequency") {
        useTunerStore().a4Frequency = clampA4(Number(value));
        return;
      }
      throw new Error(`设置领域 "tuner" 不支持字段: ${subPath}`);
    },
    getDefault(subPath) {
      if (!subPath || subPath === "a4Frequency") return A4_DEFAULT;
      throw new Error(`设置领域 "tuner" 不支持字段: ${subPath}`);
    },
    reset() {
      useTunerStore().a4Frequency = A4_DEFAULT;
    },
  };
}

function createMetronomeAdapter(): SettingsDomainAdapter {
  return {
    id: "metronome",
    getValue(subPath) {
      return readPath(useMetronomeStore().params, subPath);
    },
    setValue(subPath, value) {
      const store = useMetronomeStore();
      if (!subPath) {
        store.params = cloneValue(value) as MetronomeParams;
        return;
      }
      const next = cloneValue(store.params) as unknown as Record<
        string,
        unknown
      >;
      writePath(next, subPath, value);
      store.params = next as unknown as MetronomeParams;
    },
    getDefault(subPath) {
      return readPath(DEFAULT_PARAMS, subPath);
    },
    reset() {
      useMetronomeStore().params = cloneValue(DEFAULT_PARAMS);
    },
  };
}

function createSatbProfileAdapter(): SettingsDomainAdapter {
  return {
    id: "satbProfile",
    getValue(subPath) {
      return readPath(useSatbRuleProfileStore().profile, subPath);
    },
    setValue(subPath, value) {
      const store = useSatbRuleProfileStore();
      if (!subPath) {
        store.replaceProfile(value as RuleProfile);
        return;
      }
      const next = cloneValue(store.profile) as unknown as Record<
        string,
        unknown
      >;
      writePath(next, subPath, value);
      store.replaceProfile(next as unknown as RuleProfile);
    },
    getDefault(subPath) {
      return readPath(createDefaultRuleProfile(), subPath);
    },
    reset() {
      useSatbRuleProfileStore().resetProfile();
    },
  };
}

const adapters: Record<SettingsDomainId, SettingsDomainAdapter> = {
  general: createSettingsSliceAdapter("general"),
  cursor: createSettingsSliceAdapter("cursor"),
  magic: createSettingsSliceAdapter("magic"),
  notation: createSettingsSliceAdapter("notation"),
  chordDisplay: createSettingsSliceAdapter("chordDisplay"),
  chordDictionary: createSettingsSliceAdapter("chordDictionary"),
  piano: createSettingsSliceAdapter("piano"),
  theme: {
    id: "theme",
    getValue() {
      return useThemeStore().currentTheme;
    },
    setValue(_subPath, value) {
      useThemeStore().setTheme(String(value));
    },
    getDefault() {
      return "light";
    },
    reset() {
      useThemeStore().setTheme("light");
    },
  },
  toneSource: createToneSourceAdapter(),
  vst: createVstAdapter(),
  midiInput: createMidiInputAdapter(),
  waterfall: createWaterfallAdapter(),
  quiz: createQuizAdapter(),
  scoreScroll: createScoreScrollAdapter(),
  score3d: createScore3dAdapter(),
  tuner: createTunerAdapter(),
  metronome: createMetronomeAdapter(),
  satbProfile: createSatbProfileAdapter(),
};

export interface ParsedSettingPath {
  domain: SettingsDomainId;
  subPath: string;
}

export function parseSettingPath(path: string): ParsedSettingPath {
  const normalized = path.trim();
  if (!normalized) throw new Error("设置路径不能为空");
  const [domain, ...rest] = normalized.split(".");
  if (!isSettingsDomainId(domain)) {
    throw new Error(`未知设置领域: ${domain}`);
  }
  return { domain, subPath: rest.join(".") };
}

function adapterOf(domain: SettingsDomainId): SettingsDomainAdapter {
  const adapter = adapters[domain];
  if (!adapter) throw new Error(`设置领域未适配: ${domain}`);
  return adapter;
}

export function listSettingsDomains(): readonly SettingsDomainDefinition[] {
  return SETTINGS_DOMAINS;
}

export function getSettingsDomain(
  id: SettingsDomainId,
): SettingsDomainDefinition {
  return getSettingsDomainDefinition(id);
}

/** 读取字段值；`domain` 或 `domain.field.sub` */
export function getSetting(path: string): unknown {
  const { domain, subPath } = parseSettingPath(path);
  return adapterOf(domain).getValue(subPath);
}

/** 写入字段值（保持原持久化键与 store 校验/落盘路径） */
export function setSetting(path: string, value: unknown): void {
  const { domain, subPath } = parseSettingPath(path);
  adapterOf(domain).setValue(subPath, value);
}

export function getDefaultSetting(path: string): unknown {
  const { domain, subPath } = parseSettingPath(path);
  return adapterOf(domain).getDefault(subPath);
}

/** 字段是否偏离默认值（供字段级重置按钮的可见性判断） */
export function isSettingModified(path: string): boolean {
  return (
    JSON.stringify(getSetting(path)) !== JSON.stringify(getDefaultSetting(path))
  );
}

/** 字段级重置：回退单个字段到默认值；路径指向整个领域时等价于领域重置 */
export function resetSettingField(path: string): void {
  const { domain, subPath } = parseSettingPath(path);
  if (!subPath) {
    resetSettingsDomains([domain]);
    return;
  }
  const adapter = adapterOf(domain);
  adapter.setValue(subPath, adapter.getDefault(subPath));
}

/** 领域级重置：恢复该领域所有字段为默认值 */
export function resetSettingsDomains(
  domains: readonly SettingsDomainId[],
): void {
  const seen = new Set<SettingsDomainId>();
  for (const domain of domains) {
    if (seen.has(domain)) continue;
    seen.add(domain);
    adapterOf(domain).reset();
  }
}

/**
 * 重置全部偏好设置（阶段 1 已按约定覆盖全部设置领域）。
 * 不触碰运行数据：学习进度、MIDI 路由图/节点坐标/视口、SATB 会话、
 * 窗口状态、面板折叠状态、缓存、VST 插件文件。
 */
export function resetAllSettings(): void {
  resetSettingsDomains(SETTINGS_DOMAIN_IDS);
}

/** 把仍处于防抖队列的持久化写入立即落盘（可在下一帧/nextTick 后调用） */
export function flushSettings(): void {
  flushAllPersisted();
}

export function isSettingsSliceDomain(
  domain: SettingsDomainId,
): domain is SettingsSliceDomainId {
  return isSettingsSliceDomainId(domain);
}

export interface SettingsService {
  get(path: string): unknown;
  set(path: string, value: unknown): void;
  getDefault(path: string): unknown;
  isModified(path: string): boolean;
  resetField(path: string): void;
  resetDomains(domains: readonly SettingsDomainId[]): void;
  resetAll(): void;
  flush(): void;
  listDomains(): readonly SettingsDomainDefinition[];
}

export const settingsService: SettingsService = {
  get: getSetting,
  set: setSetting,
  getDefault: getDefaultSetting,
  isModified: isSettingModified,
  resetField: resetSettingField,
  resetDomains: resetSettingsDomains,
  resetAll: resetAllSettings,
  flush: flushSettings,
  listDomains: listSettingsDomains,
};

export function useSettingsService(): SettingsService {
  return settingsService;
}
