/**
 * 阶段 1 兼容门面：所有导航 / 重置 / 标题映射都改为从 `@/settings/registry` 派生。
 * 新增代码请直接使用 `@/settings/registry` 与 `@/settings/service`。
 */
import type { IconName } from "@/components/Icon/types";
import {
  getSettingsItemsByGroup,
  getSettingsNavItems,
  resetDomainsForRoute,
  resetScopeForRoute,
  SETTING_SECTION_LABEL_KEYS,
  SETTINGS_GROUP_LABELS,
  SETTINGS_GROUP_ORDER,
  settingKeyForRoute,
} from "@/settings/registry";
import type {
  SettingsGroupId,
  SettingsGroupedNavItem,
  SettingsNavItem,
  SettingsResetScope,
} from "@/settings/types";

export type { IconName };
export type NavItem = SettingsNavItem;
export type SettingsGroup = SettingsGroupId;
export type GroupedNavItem = SettingsGroupedNavItem;
export type { SettingsResetScope };

export const groupLabels = SETTINGS_GROUP_LABELS;
export const groupOrder = SETTINGS_GROUP_ORDER;
export const navItems: GroupedNavItem[] = getSettingsNavItems();

export {
  getSettingsItemsByGroup,
  resetDomainsForRoute,
  resetScopeForRoute,
  SETTING_SECTION_LABEL_KEYS,
  settingKeyForRoute,
};
