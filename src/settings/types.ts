import type { Component } from "vue";
import type { IconName } from "@/components/Icon/types";
import type { Settings } from "@/types";
import type { SettingsDomainId } from "./domains";

export type SettingsGroupId = "appearance" | "score" | "sound" | "practice";
export type SettingsPageKind = "form" | "tool";

export type SettingsPageLoader = () => Promise<{ default: Component }>;

export interface SettingsNavItem {
  icon: IconName;
  to: string;
  labelKey: string;
}

export interface SettingsGroupedNavItem extends SettingsNavItem {
  group: SettingsGroupId;
}

export interface SettingsPageChildDefinition {
  readonly slug: string;
  readonly routeName: string;
  readonly component: SettingsPageLoader;
}

export type SettingsPageId =
  | "general"
  | "cursor"
  | "magic"
  | "piano"
  | "waterfall-piano"
  | "notation"
  | "score"
  | "chords"
  | "chord-dictionary"
  | "sound"
  | "routing"
  | "midi-input"
  | "quiz"
  | "debug"
  | "data";

export interface SettingsPageDefinition {
  readonly id: SettingsPageId;
  /** 相对 /settings 的子路径 */
  readonly slug: string;
  /** 完整路径（/settings/...） */
  readonly path: string;
  readonly routeName: string;
  readonly labelKey: string;
  /** 页面头部的一句话说明（i18n key，可选） */
  readonly descriptionKey?: string;
  readonly icon: IconName;
  readonly group: SettingsGroupId;
  readonly kind: SettingsPageKind;
  /** 兼容旧 settingKeyForRoute / section label 映射的分组键 */
  readonly legacyKey: string;
  readonly component: SettingsPageLoader;
  /** 缺省子路由（路由名），如 /settings/chords 重定向到索引页 */
  readonly redirect?: string;
  readonly children?: readonly SettingsPageChildDefinition[];
  /** 旧路径 / 备用路径（完整路径），由路由层统一生成重定向 */
  readonly aliases?: readonly string[];
  /** 重置当前页时恢复的设置领域；空表示该页不提供重置 */
  readonly resetDomains?: readonly SettingsDomainId[];
  /** 页面级搜索额外别名（旧称、常见叫法等） */
  readonly searchKeywords?: readonly string[];
}

/** 兼容现有 resetScopeForRoute 返回值（旧 UI 测试与调用方） */
export type SettingsResetScope =
  | { kind: "settings"; key: keyof Settings }
  | { kind: "waterfall" };
