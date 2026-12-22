import { ScaleType } from "tonal";

/**
 * 音阶探索器数据表（调式/音阶大全）
 * - zh/en：中英文名（领域数据，随 locale 切换显示）
 * - tonal：tonal ScaleType 内置名（优先）
 * - intervals：tonal 未内置时按此注册（首次 import 时执行，idempotent）
 * 音级结构依据：首调记法（1 2 ♭3 …），同物异名条目指向同一 tonal 类型
 */
export interface ScaleEntry {
  id: string;
  zh: string;
  en: string;
  tonal?: string;
  intervals?: string[];
}
export interface ScaleGroup {
  id: string;
  zh: string;
  en: string;
  scales: ScaleEntry[];
}

export const SCALE_GROUPS: ScaleGroup[] = [
  {
    id: "majorMinor",
    zh: "大小调",
    en: "Major / Minor",
    scales: [
      {
        id: "naturalMajor",
        zh: "自然大调",
        en: "Natural Major",
        tonal: "major",
      },
      {
        id: "naturalMinor",
        zh: "自然小调",
        en: "Natural Minor",
        tonal: "minor",
      },
      {
        id: "harmonicMajor",
        zh: "和声大调",
        en: "Harmonic Major",
        tonal: "harmonic major",
      },
      {
        id: "harmonicMinor",
        zh: "和声小调",
        en: "Harmonic Minor",
        tonal: "harmonic minor",
      },
      {
        id: "melodicMajor",
        zh: "旋律大调",
        en: "Melodic Major",
        intervals: ["1P", "2M", "3M", "4P", "5P", "6m", "7m"],
      },
      {
        id: "melodicMinor",
        zh: "旋律小调",
        en: "Melodic Minor",
        tonal: "melodic minor",
      },
    ],
  },
  {
    id: "modes",
    zh: "中古调式",
    en: "Church Modes",
    scales: [
      { id: "ionian", zh: "伊奥尼亚", en: "Ionian", tonal: "major" },
      { id: "dorian", zh: "多利亚", en: "Dorian", tonal: "dorian" },
      { id: "phrygian", zh: "弗里几亚", en: "Phrygian", tonal: "phrygian" },
      { id: "lydian", zh: "利底亚", en: "Lydian", tonal: "lydian" },
      {
        id: "mixolydian",
        zh: "混合利底亚",
        en: "Mixolydian",
        tonal: "mixolydian",
      },
      {
        id: "aeolian",
        zh: "爱奥尼亚（自然小调）",
        en: "Aeolian",
        tonal: "minor",
      },
      { id: "locrian", zh: "洛克里亚", en: "Locrian", tonal: "locrian" },
    ],
  },
  {
    id: "harmonicMinorModes",
    zh: "和声小调系",
    en: "Harmonic Minor Modes",
    scales: [
      {
        id: "ionianSharp5",
        zh: "伊奥尼亚 ♯5",
        en: "Ionian ♯5",
        tonal: "ionian #5",
      },
      {
        id: "dorianSharp4",
        zh: "多利亚 ♯4",
        en: "Dorian ♯4",
        tonal: "dorian #4",
      },
      {
        id: "phrygianDominant",
        zh: "弗里几亚属音",
        en: "Phrygian Dominant",
        tonal: "phrygian dominant",
      },
      {
        id: "lydianSharp2",
        zh: "利底亚 ♯2",
        en: "Lydian ♯2",
        intervals: ["1P", "2A", "3M", "4A", "5P", "6M", "7M"],
      },
      {
        id: "mixolydianB9B13",
        zh: "混合利底亚 ♭9♭13",
        en: "Mixolydian ♭9♭13",
        intervals: ["1P", "2m", "3M", "4P", "5P", "6m", "7m"],
      },
      {
        id: "locrianNatural2",
        zh: "洛克里亚 ♮2",
        en: "Locrian ♮2",
        tonal: "locrian #2",
      },
      {
        id: "superLocrian",
        zh: "变化洛克里亚",
        en: "Super-Locrian / Altered",
        tonal: "super locrian",
      },
    ],
  },
  {
    id: "melodicMinorModes",
    zh: "旋律小调系",
    en: "Melodic Minor Modes",
    scales: [
      {
        id: "jazzMinor",
        zh: "爵士小调",
        en: "Jazz Minor",
        tonal: "melodic minor",
      },
      {
        id: "dorianFlat9",
        zh: "多利亚 ♭9",
        en: "Dorian ♭9",
        intervals: ["1P", "2m", "3m", "4P", "5P", "6M", "7m"],
      },
      {
        id: "lydianAugmented",
        zh: "利底亚增",
        en: "Lydian Augmented",
        tonal: "lydian augmented",
      },
      {
        id: "lydianDominant",
        zh: "利底亚属音",
        en: "Lydian Dominant",
        tonal: "lydian dominant",
      },
      {
        id: "mixolydianFlat6",
        zh: "混合利底亚 ♭6（Hindu）",
        en: "Mixolydian ♭6 (Hindu)",
        tonal: "hindu",
      },
      {
        id: "halfDiminished",
        zh: "半减（Locrian ♮2）",
        en: "Half-Diminished (Locrian ♮2)",
        tonal: "locrian #2",
      },
      {
        id: "altered",
        zh: "变化（Altered）",
        en: "Altered",
        tonal: "altered",
      },
    ],
  },
  {
    id: "pentatonic",
    zh: "五声调式",
    en: "Pentatonic",
    scales: [
      {
        id: "majorPentatonic",
        zh: "大调五声",
        en: "Major Pentatonic",
        tonal: "major pentatonic",
      },
      {
        id: "minorPentatonic",
        zh: "小调五声",
        en: "Minor Pentatonic",
        tonal: "minor pentatonic",
      },
      {
        id: "bluesPentatonic",
        zh: "布鲁斯五声",
        en: "Blues Pentatonic",
        intervals: ["1P", "3m", "4P", "5P", "6M"],
      },
      {
        id: "bluesHexatonic",
        zh: "布鲁斯六声",
        en: "Blues 6-tone",
        intervals: ["1P", "3m", "4P", "5d", "5P", "6M"],
      },
      {
        id: "bluesHeptatonic",
        zh: "布鲁斯七声",
        en: "Blues Heptatonic",
        intervals: ["1P", "3m", "4P", "5d", "5P", "6M", "7m"],
      },
      {
        id: "japaneseHirajoshi",
        zh: "日本都节音阶",
        en: "Japanese Hirajoshi",
        intervals: ["1P", "2m", "4P", "5P", "7m"],
      },
      {
        id: "insen",
        zh: "日本律音阶",
        en: "In-sen",
        intervals: ["1P", "2m", "4P", "5P", "7m"],
      },
    ],
  },
  {
    id: "chinesePentatonic",
    zh: "中国五声",
    en: "Chinese Pentatonic",
    scales: [
      { id: "gong", zh: "宫调式", en: "Gong", tonal: "major pentatonic" },
      {
        id: "shang",
        zh: "商调式",
        en: "Shang",
        intervals: ["1P", "2M", "4P", "5P", "6M"],
      },
      {
        id: "jue",
        zh: "角调式",
        en: "Jue",
        intervals: ["1P", "3m", "4P", "6m", "7m"],
      },
      {
        id: "zhi",
        zh: "徵调式",
        en: "Zhi",
        intervals: ["1P", "2M", "4P", "5P", "6M"],
      },
      {
        id: "yu",
        zh: "羽调式",
        en: "Yu",
        tonal: "minor pentatonic",
      },
    ],
  },
  {
    id: "chineseHeptatonic",
    zh: "中国七声",
    en: "Chinese Heptatonic",
    scales: [
      {
        id: "qingyue",
        zh: "清乐音阶",
        en: "Qingyue",
        tonal: "major",
      },
      {
        id: "yayue",
        zh: "雅乐音阶",
        en: "Yayue",
        tonal: "lydian",
      },
      {
        id: "yanyue",
        zh: "燕乐音阶",
        en: "Yanyue",
        tonal: "mixolydian",
      },
    ],
  },
  {
    id: "bluesJazz",
    zh: "布鲁斯 / 爵士",
    en: "Blues / Jazz",
    scales: [
      { id: "blues", zh: "布鲁斯音阶", en: "Blues Scale", tonal: "blues" },
      {
        id: "bluesMixed",
        zh: "混合布鲁斯",
        en: "Blues Variation",
        intervals: ["1P", "3m", "3M", "4P", "5d", "5P", "7m"],
      },
      {
        id: "auxiliaryBlues",
        zh: "辅助布鲁斯",
        en: "Auxiliary Blues",
        intervals: ["1P", "2M", "3m", "3M", "4P", "5d", "5P", "6M", "7m"],
      },
      {
        id: "majorBlues",
        zh: "蓝调大音阶",
        en: "Major Blues",
        tonal: "major blues",
      },
      {
        id: "bebopDominant",
        zh: "Bebop 属音阶",
        en: "Bebop Dominant",
        tonal: "bebop",
      },
    ],
  },
  {
    id: "symmetric",
    zh: "对称音阶",
    en: "Symmetric",
    scales: [
      {
        id: "wholeTone",
        zh: "全音音阶",
        en: "Whole Tone",
        tonal: "whole tone",
      },
      {
        id: "diminishedWholeHalf",
        zh: "全-半减音阶",
        en: "Whole-Half Diminished",
        tonal: "diminished",
      },
      {
        id: "diminishedHalfWhole",
        zh: "半-全减音阶",
        en: "Half-Whole Diminished",
        tonal: "half-whole diminished",
      },
      { id: "augmented", zh: "增音阶", en: "Augmented", tonal: "augmented" },
    ],
  },
  {
    id: "ethnic",
    zh: "民族 / 特色",
    en: "Ethnic / Exotic",
    scales: [
      {
        id: "hungarianMinor",
        zh: "匈牙利小调",
        en: "Hungarian Minor",
        tonal: "hungarian minor",
      },
      {
        id: "doubleHarmonic",
        zh: "双和声 / 拜占庭",
        en: "Double Harmonic",
        tonal: "double harmonic major",
      },
      {
        id: "neapolitanMajor",
        zh: "拿波里大调",
        en: "Neapolitan Major",
        tonal: "neapolitan major",
      },
      {
        id: "neapolitanMinor",
        zh: "拿波里小调",
        en: "Neapolitan Minor",
        intervals: ["1P", "2m", "3m", "4P", "5P", "6m", "7M"],
      },
      {
        id: "spanishOctatonic",
        zh: "西班牙八声",
        en: "Spanish Scale",
        tonal: "spanish heptatonic",
      },
      {
        id: "gypsyMinor",
        zh: "吉普赛音阶",
        en: "Gypsy",
        intervals: ["1P", "3m", "4A", "5P", "6m", "7m"],
      },
      {
        id: "hungarianMajor",
        zh: "匈牙利音阶",
        en: "Hungarian Major",
        tonal: "hungarian major",
      },
      {
        id: "indian",
        zh: "印度音阶",
        en: "Indian",
        intervals: ["1P", "2M", "3M", "4P", "5P", "5A", "7m"],
      },
      { id: "persian", zh: "波斯音阶", en: "Persian", tonal: "persian" },
      { id: "egyptian", zh: "埃及音阶", en: "Egyptian", tonal: "egyptian" },
      { id: "oriental", zh: "东方音阶", en: "Oriental", tonal: "oriental" },
      {
        id: "arabicScale",
        zh: "阿拉伯音阶",
        en: "Arabic",
        tonal: "spanish",
      },
    ],
  },
  {
    id: "supplement",
    zh: "补充",
    en: "Supplement",
    scales: [
      { id: "chromatic", zh: "半音音阶", en: "Chromatic", tonal: "chromatic" },
    ],
  },
];

// 注册 tonal 未内置的音阶。注意两点：
// 1. tonal API 参数顺序：add(intervals, name)
// 2. Scale.get 会把类型 token lowercase，故注册名必须全小写
for (const group of SCALE_GROUPS) {
  for (const entry of group.scales) {
    if (!entry.tonal && entry.intervals) {
      ScaleType.add(entry.intervals, entry.id.toLowerCase());
    }
  }
}

/** 条目对应的 tonal 类型名（注册名或内置名） */
export function scaleTypeName(entry: ScaleEntry): string {
  return entry.tonal ?? entry.id.toLowerCase();
}

/** 所有音阶条目（扁平） */
export function allScaleEntries(): ScaleEntry[] {
  return SCALE_GROUPS.flatMap((g) => g.scales);
}
