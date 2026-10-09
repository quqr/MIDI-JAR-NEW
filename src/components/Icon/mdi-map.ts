import type { IconName } from "./types";

/**
 * MDI 图标名 → 项目内部 IconName 的映射（取并集）。
 * ModuleCard 与 AppBreadcrumb 共用，新增图标只改这一处。
 */
export const MDI_TO_ICON: Record<string, IconName> = {
  "mdi-home": "home",
  "mdi-music-note": "music",
  "mdi-music-note-half": "music-note",
  "mdi-music-note-eighth": "music-note",
  "mdi-piano": "piano",
  "mdi-dictionary": "dictionary",
  "mdi-settings": "settings",
  "mdi-circle-of-fifths": "circle-of-fifths",
  "mdi-metronome": "metronome",
  "mdi-plugin": "plugin",
  "mdi-file-music-outline": "file-music",
  "mdi-help-circle-outline": "help-circle",
  "mdi-circle-outline": "circle",
  "mdi-book-open-page-variant": "book",
  "mdi-swap-horizontal": "swap",
  "mdi-bug": "bug",
  "mdi-tune-vertical": "tuner",
  "mdi-cube-outline": "layers",
  "mdi-puzzle": "plugin",
};

export function mapMdiToIcon(mdiName: string): IconName {
  return MDI_TO_ICON[mdiName] ?? "home";
}
