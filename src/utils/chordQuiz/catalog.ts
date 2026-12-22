import { getChord } from "@tonaljs/chord";
import type { QuizDifficulty } from "@/types";

/** 和弦族：用于易混对照（同族且音级集合只差 1 个音的类型互为兄弟） */
export type ChordFamily =
  | "major"
  | "minor"
  | "dominant"
  | "altered"
  | "diminished"
  | "sus"
  | "augmented";

export interface ChordCatalogEntry {
  /** tonal 类型名（getChord(type, root) 必须可解析） */
  type: string;
  /** i18n 键后缀：quiz.catalog.<nameKey> */
  nameKey: string;
  /** 构成音级（与 tonal 实际音一致，按度数升序） */
  degrees: readonly string[];
  family: ChordFamily;
  /** 识别题难度：按类型复杂度 */
  recognition: QuizDifficulty;
}

/**
 * 和弦目录单一事实来源。
 * 构成题难度不写在条目里，由 buildConstructionTier 按实际音数派生
 * （tonal 的 11 / 7b13 / 9b13 会省音，不能按类型名硬编码）。
 */
export const CHORD_CATALOG: readonly ChordCatalogEntry[] = [
  // 入门（识别 8 种）
  {
    type: "M",
    nameKey: "major",
    degrees: ["1", "3", "5"],
    family: "major",
    recognition: "easy",
  },
  {
    type: "m",
    nameKey: "minor",
    degrees: ["1", "b3", "5"],
    family: "minor",
    recognition: "easy",
  },
  {
    type: "dim",
    nameKey: "diminished",
    degrees: ["1", "b3", "b5"],
    family: "diminished",
    recognition: "easy",
  },
  {
    type: "aug",
    nameKey: "augmented",
    degrees: ["1", "3", "#5"],
    family: "augmented",
    recognition: "easy",
  },
  {
    type: "sus2",
    nameKey: "sus2",
    degrees: ["1", "2", "5"],
    family: "sus",
    recognition: "easy",
  },
  {
    type: "sus4",
    nameKey: "sus4",
    degrees: ["1", "4", "5"],
    family: "sus",
    recognition: "easy",
  },
  {
    type: "5",
    nameKey: "power",
    degrees: ["1", "5"],
    family: "sus",
    recognition: "easy",
  },
  {
    type: "7",
    nameKey: "dominant7",
    degrees: ["1", "3", "5", "b7"],
    family: "dominant",
    recognition: "easy",
  },
  // 进阶（识别 13 种）
  {
    type: "M7",
    nameKey: "major7",
    degrees: ["1", "3", "5", "7"],
    family: "major",
    recognition: "intermediate",
  },
  {
    type: "m7",
    nameKey: "minor7",
    degrees: ["1", "b3", "5", "b7"],
    family: "minor",
    recognition: "intermediate",
  },
  {
    type: "m7b5",
    nameKey: "halfDim7",
    degrees: ["1", "b3", "b5", "b7"],
    family: "diminished",
    recognition: "intermediate",
  },
  {
    type: "dim7",
    nameKey: "diminished7",
    degrees: ["1", "b3", "b5", "bb7"],
    family: "diminished",
    recognition: "intermediate",
  },
  {
    type: "mMaj7",
    nameKey: "minorMajor7",
    degrees: ["1", "b3", "5", "7"],
    family: "minor",
    recognition: "intermediate",
  },
  {
    type: "6",
    nameKey: "major6",
    degrees: ["1", "3", "5", "6"],
    family: "major",
    recognition: "intermediate",
  },
  {
    type: "m6",
    nameKey: "minor6",
    degrees: ["1", "b3", "5", "6"],
    family: "minor",
    recognition: "intermediate",
  },
  {
    type: "7sus4",
    nameKey: "dominant7sus4",
    degrees: ["1", "4", "5", "b7"],
    family: "dominant",
    recognition: "intermediate",
  },
  {
    type: "add9",
    nameKey: "add9",
    degrees: ["1", "3", "5", "9"],
    family: "major",
    recognition: "intermediate",
  },
  {
    type: "madd9",
    nameKey: "minorAdd9",
    degrees: ["1", "b3", "5", "9"],
    family: "minor",
    recognition: "intermediate",
  },
  {
    type: "M7b5",
    nameKey: "major7b5",
    degrees: ["1", "3", "b5", "7"],
    family: "diminished",
    recognition: "intermediate",
  },
  {
    type: "m7#5",
    nameKey: "minor7sharp5",
    degrees: ["1", "b3", "#5", "b7"],
    family: "minor",
    recognition: "intermediate",
  },
  {
    type: "6/9",
    nameKey: "sixNine",
    degrees: ["1", "3", "5", "6", "9"],
    family: "major",
    recognition: "intermediate",
  },
  // 专家（识别 22 种）
  {
    type: "9",
    nameKey: "dominant9",
    degrees: ["1", "3", "5", "b7", "9"],
    family: "dominant",
    recognition: "expert",
  },
  {
    type: "maj9",
    nameKey: "major9",
    degrees: ["1", "3", "5", "7", "9"],
    family: "major",
    recognition: "expert",
  },
  {
    type: "m9",
    nameKey: "minor9",
    degrees: ["1", "b3", "5", "b7", "9"],
    family: "minor",
    recognition: "expert",
  },
  {
    type: "11",
    nameKey: "dominant11",
    degrees: ["1", "5", "b7", "9", "11"],
    family: "dominant",
    recognition: "expert",
  },
  {
    type: "m11",
    nameKey: "minor11",
    degrees: ["1", "b3", "5", "b7", "9", "11"],
    family: "minor",
    recognition: "expert",
  },
  {
    type: "13",
    nameKey: "dominant13",
    degrees: ["1", "3", "5", "b7", "9", "13"],
    family: "dominant",
    recognition: "expert",
  },
  {
    type: "maj13",
    nameKey: "major13",
    degrees: ["1", "3", "5", "7", "9", "13"],
    family: "major",
    recognition: "expert",
  },
  {
    type: "7b5",
    nameKey: "dominant7b5",
    degrees: ["1", "3", "b5", "b7"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7#5",
    nameKey: "dominant7sharp5",
    degrees: ["1", "3", "#5", "b7"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7b9",
    nameKey: "dominant7b9",
    degrees: ["1", "3", "5", "b7", "b9"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7#9",
    nameKey: "dominant7sharp9",
    degrees: ["1", "3", "5", "b7", "#9"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7#11",
    nameKey: "dominant7sharp11",
    degrees: ["1", "3", "5", "b7", "#11"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7b13",
    nameKey: "dominant7b13",
    degrees: ["1", "3", "b7", "b13"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7alt",
    nameKey: "dominant7alt",
    degrees: ["1", "3", "#5", "b7", "#9"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "9#11",
    nameKey: "dominant9sharp11",
    degrees: ["1", "3", "5", "b7", "9", "#11"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "13b9",
    nameKey: "dominant13b9",
    degrees: ["1", "3", "5", "b7", "b9", "13"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "9b13",
    nameKey: "dominant9b13",
    degrees: ["1", "3", "b7", "9", "b13"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7#5b9",
    nameKey: "dominant7sharp5b9",
    degrees: ["1", "3", "#5", "b7", "b9"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "7#9b13",
    nameKey: "dominant7sharp9b13",
    degrees: ["1", "3", "5", "b7", "#9", "b13"],
    family: "altered",
    recognition: "expert",
  },
  {
    type: "13sus4",
    nameKey: "dominant13sus4",
    degrees: ["1", "4", "5", "b7", "9", "13"],
    family: "dominant",
    recognition: "expert",
  },
  {
    type: "9sus4",
    nameKey: "dominant9sus4",
    degrees: ["1", "4", "5", "b7", "9"],
    family: "dominant",
    recognition: "expert",
  },
  {
    type: "maj7#5",
    nameKey: "major7sharp5",
    degrees: ["1", "3", "#5", "7"],
    family: "major",
    recognition: "expert",
  },
] as const;

export const CATALOG_BY_TYPE: ReadonlyMap<string, ChordCatalogEntry> = new Map(
  CHORD_CATALOG.map((entry) => [entry.type, entry]),
);

export function getCatalogEntry(type: string): ChordCatalogEntry | undefined {
  return CATALOG_BY_TYPE.get(type);
}

/** 构成题难度：按实际音数（<=3 入门，4 进阶，>=5 专家） */
export function constructionTierOf(type: string): QuizDifficulty {
  const count = getChord(type, "C").notes.length;
  if (count <= 3) return "easy";
  if (count === 4) return "intermediate";
  return "expert";
}

/** 某类题型在某难度档的全部和弦类型（顺序与目录一致） */
export function catalogTypesFor(
  scope: "recognition" | "construction",
  difficulty: QuizDifficulty,
): string[] {
  return CHORD_CATALOG.filter((entry) =>
    scope === "recognition"
      ? entry.recognition === difficulty
      : constructionTierOf(entry.type) === difficulty,
  ).map((entry) => entry.type);
}

export const ALL_CATALOG_TYPES: readonly string[] = CHORD_CATALOG.map(
  (entry) => entry.type,
);
