/**
 * 持久化键注册表（REL-01）。
 *
 * 这里是全项目持久化键的唯一清单：新增 localStorage / sessionStorage 键必须先在此登记，
 * 再通过 `createPersisted` 或受管读写使用。注册表描述「这个键归谁、什么形态、
 * 是否进入备份、清缓存时怎么处理」，本身不读写存储。
 *
 * 与 `docs/PROJECT_MASTER.md` §5.1 初稿的差异以本文件为准（已按代码核对）：
 * - `waterfall-panel-settings` / `waterfall-panel-library` 只是 Waterfall 侧栏的 DOM id，不是存储键；
 * - `midi-jar-sampler-state` / `midi-jar-sampler-cached-instruments` 仅作为旧版本遗留键被读取后清理；
 * - `chord-dictionary-recent` 位于 sessionStorage，不属于持久备份。
 */

export type PersistenceMedium = "local" | "session" | "cache";

/** 磁盘值形态：v-data=`{v,data}` 信封；legacy=旧版自定义信封；raw=裸 JSON 值 */
export type PersistenceEnvelope = "v-data" | "legacy" | "raw";

/**
 * 清缓存（设置 → 高级调试 → 缓存管理）的处理策略：
 * - preserve：全局基础数据，永远保留；
 * - managed：业务/用户数据，由功能自己管理，缓存清理不触碰；
 * - clearable：可重建的缓存/UI 状态，缓存清理只删除这些键；
 * - separate：体积大或独立管理（如录制），不进入缓存清理；
 * - session：会话级存储，关闭标签页自然清理。
 */
export type PersistenceCleanupPolicy =
  | "preserve"
  | "managed"
  | "clearable"
  | "separate"
  | "session";

export interface PersistenceRegistryEntry {
  readonly key: string;
  /** 归属模块（store / feature） */
  readonly owner: string;
  readonly medium: PersistenceMedium;
  readonly envelope: PersistenceEnvelope;
  /** `{ v, data }` 信封的 schema 版本；非信封或非版本化数据为 null */
  readonly version: number | null;
  /** 是否默认进入设置/数据备份 */
  readonly backup: boolean;
  readonly cleanup: PersistenceCleanupPolicy;
  readonly description: string;
}

/** CacheStorage 名称包含该标记时视为本项目缓存 */
export const PROJECT_CACHE_MARKER = "midi-jar";

export const PERSISTENCE_REGISTRY: readonly PersistenceRegistryEntry[] = [
  {
    key: "midi-jar-settings",
    owner: "settings",
    medium: "local",
    envelope: "v-data",
    version: 2,
    backup: true,
    cleanup: "preserve",
    description: "全局设置",
  },
  {
    key: "midi-jar-theme",
    owner: "theme",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: true,
    cleanup: "preserve",
    description: "主题名称",
  },
  {
    key: "chord-quiz-settings",
    owner: "chordQuiz.settings",
    medium: "local",
    envelope: "v-data",
    version: 3,
    backup: true,
    cleanup: "managed",
    description: "ChordQuiz 设置",
  },
  {
    key: "chord-quiz-progress",
    owner: "chordQuiz.progress",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "ChordQuiz 学习进度（不随缓存清理）",
  },
  {
    key: "midi-jar-routes",
    owner: "midiRouting",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: true,
    cleanup: "managed",
    description: "MIDI 路由图",
  },
  {
    key: "midi-jar-node-positions",
    owner: "midiRouting",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "路由节点坐标（可重建）",
  },
  {
    key: "midi-jar-viewport",
    owner: "midiRouting",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "路由视口（可重建）",
  },
  {
    key: "midi-jar-vst-state",
    owner: "vst",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: true,
    cleanup: "managed",
    description: "VST 插件路径与扫描目录",
  },
  {
    key: "midi-jar-tone-source",
    owner: "vst",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: true,
    cleanup: "managed",
    description: "音源选择与发声开关",
  },
  {
    key: "midi-jar-midi-input",
    owner: "midiInput",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "MIDI 输入设备与通道过滤",
  },
  {
    key: "midi-jar-satb-session",
    owner: "satbSession",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "SATB 会话",
  },
  {
    key: "midi-jar-satb-rule-profile",
    owner: "satbRuleProfile",
    medium: "local",
    envelope: "v-data",
    version: 2,
    backup: true,
    cleanup: "managed",
    description: "SATB 规则档案",
  },
  {
    key: "midi-jar-window-state",
    owner: "windowState",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "窗口状态与最近路由（机器相关，可重建）",
  },
  {
    key: "midi-jar-color-picker-recents",
    owner: "colorPicker",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "颜色选择器最近项（可重建）",
  },
  {
    key: "waterfall-piano-settings",
    owner: "waterfallPiano",
    medium: "local",
    envelope: "v-data",
    version: 6,
    backup: true,
    cleanup: "managed",
    description: "Waterfall 设置",
  },
  {
    key: "waterfall-piano-settings__version",
    owner: "waterfallPiano",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "Waterfall 旧版兄弟版本键（迁移后删除）",
  },
  {
    key: "waterfall-piano-recordings",
    owner: "waterfallPiano.recorder",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "separate",
    description: "Waterfall 录制（大对象，默认不备份）",
  },
  {
    key: "midi-jar-score-scroll-settings",
    owner: "scoreScroll",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "ScoreScroll 设置",
  },
  {
    key: "score3d-settings",
    owner: "score3d",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "Score3D 设置",
  },
  {
    key: "tuner-settings",
    owner: "tuner",
    medium: "local",
    envelope: "legacy",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "调音器设置（{version,a4Frequency}）",
  },
  {
    key: "metronome-settings",
    owner: "metronome",
    medium: "local",
    envelope: "v-data",
    version: 1,
    backup: true,
    cleanup: "managed",
    description: "节拍器设置",
  },
  {
    key: "midi-jar-sampler-state",
    owner: "legacy.sampler",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "旧版采样器状态（读取迁移后删除）",
  },
  {
    key: "midi-jar-sampler-cached-instruments",
    owner: "legacy.sampler",
    medium: "local",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "clearable",
    description: "旧版采样器缓存（读取迁移后删除）",
  },
  {
    key: "chord-dictionary-recent",
    owner: "chordDictionary",
    medium: "session",
    envelope: "raw",
    version: null,
    backup: false,
    cleanup: "session",
    description: "词典最近浏览（sessionStorage）",
  },
];

const entriesByKey = new Map<string, PersistenceRegistryEntry>(
  PERSISTENCE_REGISTRY.map((entry) => [entry.key, entry]),
);

export function getPersistenceEntry(
  key: string,
): PersistenceRegistryEntry | undefined {
  return entriesByKey.get(key);
}

export function getPersistenceEntriesByMedium(
  medium: PersistenceMedium,
): PersistenceRegistryEntry[] {
  return PERSISTENCE_REGISTRY.filter((entry) => entry.medium === medium);
}

/** 进入设置/数据备份的键（REL-02 依据） */
export function getBackupKeys(): string[] {
  return PERSISTENCE_REGISTRY.filter(
    (entry) => entry.backup && entry.medium === "local",
  ).map((entry) => entry.key);
}

/** 缓存清理允许删除的键：只有显式声明 clearable 的注册项 */
export function getClearableKeys(): string[] {
  return PERSISTENCE_REGISTRY.filter(
    (entry) => entry.medium === "local" && entry.cleanup === "clearable",
  ).map((entry) => entry.key);
}

export function isPreservedKey(key: string): boolean {
  const entry = entriesByKey.get(key);
  return entry?.medium === "local" && entry.cleanup === "preserve";
}

export function isClearableKey(key: string): boolean {
  const entry = entriesByKey.get(key);
  return entry?.medium === "local" && entry.cleanup === "clearable";
}

export function isProjectCacheName(name: string): boolean {
  return name.includes(PROJECT_CACHE_MARKER);
}

/** 开发期一致性校验：createPersisted 的版本号必须与注册表登记一致 */
export function assertRegistryVersion(key: string, version: number): void {
  const entry = entriesByKey.get(key);
  if (!entry) return;
  if (entry.envelope === "v-data" && entry.version !== version) {
    console.warn(
      `[PersistenceRegistry] ${key} 版本不一致：注册表 v${entry.version}，createPersisted v${version}`,
    );
  }
}
