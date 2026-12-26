/**
 * 统一设置服务的领域划分。
 *
 * 每个领域对应一份「用户偏好」持久化数据，storageKeys 指向
 * `PERSISTENCE_REGISTRY` 中已登记的键（阶段 1 保留原键，不做物理合并）。
 * 运行数据（学习进度、路由图、会话、窗口状态、缓存）不属于设置领域。
 */
export const SETTINGS_DOMAIN_IDS = [
  "general",
  "cursor",
  "magic",
  "notation",
  "chordDisplay",
  "chordDictionary",
  "piano",
  "theme",
  "toneSource",
  "vst",
  "midiInput",
  "waterfall",
  "quiz",
  "scoreScroll",
  "score3d",
  "tuner",
  "metronome",
  "satbProfile",
] as const;

export type SettingsDomainId = (typeof SETTINGS_DOMAIN_IDS)[number];

export interface SettingsDomainDefinition {
  readonly id: SettingsDomainId;
  /** 对应的持久化键；多个领域共享 midi-jar-settings 时按领域切片读写 */
  readonly storageKeys: readonly string[];
  /** 与 PERSISTENCE_REGISTRY.owner 对齐的归属标识 */
  readonly owner: string;
  readonly description: string;
}

export const SETTINGS_DOMAINS: readonly SettingsDomainDefinition[] = [
  {
    id: "general",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "通用设置（语言、帧率显示）",
  },
  {
    id: "cursor",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "自定义光标设置",
  },
  {
    id: "magic",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "界面特效设置",
  },
  {
    id: "notation",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "乐谱记法设置",
  },
  {
    id: "chordDisplay",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "和弦显示模块设置",
  },
  {
    id: "chordDictionary",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "和弦词典设置",
  },
  {
    id: "piano",
    storageKeys: ["midi-jar-settings"],
    owner: "settings",
    description: "钢琴键盘设置",
  },
  {
    id: "theme",
    storageKeys: ["midi-jar-theme"],
    owner: "theme",
    description: "主题名称",
  },
  {
    id: "toneSource",
    storageKeys: ["midi-jar-tone-source"],
    owner: "vst",
    description: "音源选择与发声开关",
  },
  {
    id: "vst",
    storageKeys: ["midi-jar-vst-state"],
    owner: "vst",
    description: "VST 插件路径与扫描目录",
  },
  {
    id: "midiInput",
    storageKeys: ["midi-jar-midi-input"],
    owner: "midiInput",
    description: "MIDI 输入设备与通道过滤",
  },
  {
    id: "waterfall",
    storageKeys: ["waterfall-piano-settings"],
    owner: "waterfallPiano",
    description: "瀑布流钢琴设置",
  },
  {
    id: "quiz",
    storageKeys: ["chord-quiz-settings"],
    owner: "chordQuiz.settings",
    description: "和弦练习设置",
  },
  {
    id: "scoreScroll",
    storageKeys: ["midi-jar-score-scroll-settings"],
    owner: "scoreScroll",
    description: "乐谱滚动设置",
  },
  {
    id: "score3d",
    storageKeys: ["score3d-settings"],
    owner: "score3d",
    description: "3D 乐谱设置",
  },
  {
    id: "tuner",
    storageKeys: ["tuner-settings"],
    owner: "tuner",
    description: "调音器设置",
  },
  {
    id: "metronome",
    storageKeys: ["metronome-settings"],
    owner: "metronome",
    description: "节拍器设置",
  },
  {
    id: "satbProfile",
    storageKeys: ["midi-jar-satb-rule-profile"],
    owner: "satbRuleProfile",
    description: "SATB 规则档案",
  },
];

const domainIds = new Set<string>(SETTINGS_DOMAIN_IDS);

export function isSettingsDomainId(value: string): value is SettingsDomainId {
  return domainIds.has(value);
}

export function getSettingsDomainDefinition(
  id: SettingsDomainId,
): SettingsDomainDefinition {
  const found = SETTINGS_DOMAINS.find((domain) => domain.id === id);
  if (!found) throw new Error(`未知设置领域: ${id}`);
  return found;
}

/** 属于 `midi-jar-settings` 内的切片领域（供 registry 兼容旧 resetScope 使用） */
export const SETTINGS_SLICE_DOMAIN_IDS = [
  "general",
  "cursor",
  "magic",
  "notation",
  "chordDisplay",
  "chordDictionary",
  "piano",
] as const;

export type SettingsSliceDomainId = (typeof SETTINGS_SLICE_DOMAIN_IDS)[number];

const sliceIds = new Set<string>(SETTINGS_SLICE_DOMAIN_IDS);

export function isSettingsSliceDomainId(
  value: string,
): value is SettingsSliceDomainId {
  return sliceIds.has(value);
}
