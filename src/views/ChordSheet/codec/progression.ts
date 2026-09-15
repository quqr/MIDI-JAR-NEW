/**
 * iReal Pro 和弦进行串（明文）的双向编解码。
 *
 * 文法要点：
 * - `|` 单小节线，`[` `]` 双线段，`{` `}` 反复段，`Z` 终止线，`N1/N2/N3` 尾括号
 * - `*x` 段落记号（i/v/A…），`S` Segno，`Q` Coda，`f` 延长记号，`U` 停止
 * - `T44` 等拍号，`<...>` 谱上文本（含位置码，原样保留）
 * - 和弦 = 根音(A-G + #/b) + 质量 + 可选 `/低音`；`W` 重复前和弦，
 *   `x` 复制上一小节，`r` 复制前两小节（解析时展开为具体和弦）
 * - 空格占拍：和弦后每多一个空格多占一拍；`,` 为同拍分隔；`p` push；`n` N.C.；
 *   `(…)` 括号和弦；`*…*` 自定义质量
 */
import { Chord } from "tonal";
import type {
  ChordUnit,
  Measure,
  MeasureMark,
  TimeSignature,
} from "../domain/types";
import { TIME_SIGNATURES } from "../domain/types";

/** 质量读取的终止字符（与源格式一致）。 */
const QUALITY_STOP = new Set([
  " ",
  "/",
  ",",
  ")",
  "(",
  "<",
  "|",
  "[",
  "]",
  "{",
  "}",
  "Z",
  "p",
]);

/**
 * irealb ASCII 质量 → 标准 symbol 后缀，仅列差异项；未列出的原样透传
 * （多数 ASCII 如 "7b9"、"-7b5"、"7alt" 本就是 tonal 可解析的写法）。
 */
const ASCII_TO_SYMBOL: Record<string, string> = {
  // 大七系
  "^": "maj7",
  "^7": "maj7",
  "^9": "maj9",
  "^13": "maj13",
  "^7#11": "maj7#11",
  "^7#5": "maj7#5",
  "^+": "maj7#5",
  "^#5": "aug",
  "^9#11": "maj9#11",
  "^13#11": "maj13#11",
  // 小系
  "-": "m",
  "-6": "m6",
  "-69": "m69",
  "-7": "m7",
  "-#5": "m#5",
  "-add9": "madd9",
  "-add4": "madd4",
  "-^7": "mMaj7",
  "-^9": "mMaj9",
  // 属七系
  "7+": "7#5",
  "9+": "9#5",
  alt: "7alt",
  "7sus": "7sus4",
  "9sus": "9sus4",
  "13sus": "13sus4",
  "7susb9": "7b9sus",
  "7susb9b13": "7sus4b9b13",
  // 减与半减
  o: "dim",
  o7: "dim7",
  h: "m7b5",
  h7: "m7b5",
  // 挂留与加音
  sus: "sus4",
  // 三音与六音系
  "+": "aug",
};

/**
 * 标准 symbol 后缀 → irealb ASCII，仅列差异项；未列出且 tonal 可解析的后缀
 * 原样透传。tonal 不识别的 irealb ASCII（如 "^11"、"h9"）也登记在此，保证原样回写。
 */
const SYMBOL_TO_ASCII: Record<string, string> = {
  maj7: "^7",
  maj9: "^9",
  maj13: "^13",
  "maj7#11": "^7#11",
  "maj7#5": "^7#5",
  "maj9#11": "^9#11",
  "maj13#11": "^13#11",
  m: "-",
  m6: "-6",
  m69: "-69",
  m7: "-7",
  "m#5": "-#5",
  madd9: "-add9",
  madd4: "-add4",
  mMaj7: "-^7",
  mMaj9: "-^9",
  "7sus4": "7sus",
  "9sus4": "9sus",
  "13sus4": "13sus",
  "7sus4b9b13": "7susb9b13",
  dim: "o",
  dim7: "o7",
  aug: "+",
  m7b5: "h7",
  // tonal 不识别、需原样回写的 irealb ASCII
  "^11": "^11",
  "^#11": "^#11",
  "^7b5": "^7b5",
  "^b5": "^b5",
  "^7#9": "^7#9",
  "-7b6": "-7b6",
  "-b6": "-b6",
  "-add2": "-add2",
  "-^": "-^",
  "-^11": "-^11",
  "-^13": "-^13",
  "7susadd3": "7susadd3",
  "7b13sus": "7b13sus",
  "7susb13": "7susb13",
  h9: "h9",
  add4: "add4",
  "o^": "o^",
  "o^7": "o^7",
};

/** symbol 中根音部分的长度（字母 + 可选升降号）。 */
function rootLength(symbol: string): number {
  return symbol.length > 1 && (symbol[1] === "#" || symbol[1] === "b") ? 2 : 1;
}

/** 标准 symbol → irealb ASCII 和弦；无法映射且 tonal 不识别的按自定义质量 *…* 回写。 */
function symbolToAscii(symbol: string): string {
  const root = symbol.slice(0, rootLength(symbol));
  const suffix = symbol.slice(root.length);
  const mapped = SYMBOL_TO_ASCII[suffix];
  if (mapped !== undefined) return root + mapped;
  if (!suffix || !Chord.get(symbol).empty) return root + suffix;
  return `${root}*${suffix}*`;
}

const ROOT_START = /[A-GW]/;
const TOKEN_START = /^[A-GWn]/;

function emptyMeasure(): Measure {
  return { units: [], marks: [] };
}

function fail(index: number, message: string): never {
  throw new Error(`${message} (progression index ${index})`);
}

function cloneUnit(unit: ChordUnit): ChordUnit {
  return { ...unit };
}

function measureHasContent(m: Measure): boolean {
  return (
    m.units.length > 0 ||
    m.marks.length > 0 ||
    Boolean(m.ending || m.timeSignature || m.openBar)
  );
}

export function parseProgression(s: string): Measure[] {
  const measures: Measure[] = [];
  let cur = emptyMeasure();
  /** 当前小节是否由段落小节线（[ ] { } Z）开启，决定 `*x` 段落记号的归属。 */
  let curSectional = false;
  let unit: ChordUnit | null = null;
  let parenNext = false;
  let pendingLabel: string | null = null;
  let repeatOpen = false;
  let currentTimeSignature: TimeSignature | undefined;

  const hasChord = () => unit !== null || cur.units.length > 0;

  const flushUnit = () => {
    if (unit) {
      cur.units.push(unit);
      unit = null;
    }
  };

  const newMeasure = (sectional: boolean) => {
    cur = emptyMeasure();
    curSectional = sectional;
    if (sectional && pendingLabel !== null) {
      cur.marks.push({ type: "section", letter: pendingLabel });
      pendingLabel = null;
    }
  };

  const closeMeasure = (bar: Measure["closeBar"], sectional: boolean) => {
    flushUnit();
    if (measureHasContent(cur)) {
      measures.push({ ...cur, closeBar: bar });
    }
    newMeasure(sectional);
  };

  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    switch (ch) {
      case " ":
        if (unit) unit.beats = (unit.beats ?? 1) + 1;
        break;

      case "p": {
        const prevMeasure = measures[measures.length - 1];
        const target =
          unit ??
          cur.units[cur.units.length - 1] ??
          prevMeasure?.units[prevMeasure.units.length - 1];
        if (target) target.push = true;
        break;
      }

      case "|":
        closeMeasure("|", false);
        break;

      case "[": {
        if (hasChord()) closeMeasure("|", true);
        else newMeasure(true);
        cur.openBar = "[";
        break;
      }

      case "{": {
        if (hasChord()) closeMeasure("|", true);
        else newMeasure(true);
        cur.openBar = "{";
        repeatOpen = true;
        break;
      }

      case "}": {
        if (!repeatOpen) fail(i, "repeat end without repeat start");
        if (!hasChord()) fail(i, "repeat end on empty measure");
        closeMeasure("}", true);
        repeatOpen = false;
        break;
      }

      case "]":
        closeMeasure("]", true);
        break;

      case "Z":
        closeMeasure("Z", true);
        break;

      case "N": {
        i++;
        const digit = s[i];
        if (!digit || !"123".includes(digit)) fail(i, "invalid ending number");
        cur.ending = digit as Measure["ending"];
        break;
      }

      case "S":
        cur.marks.push({ type: "segno", trailing: hasChord() });
        break;

      case "Q":
        cur.marks.push({ type: "coda", trailing: hasChord() });
        break;

      case "f":
        cur.marks.push({ type: "fermata", trailing: hasChord() });
        break;

      case "U":
        cur.marks.push({ type: "stop", trailing: true });
        break;

      case "T": {
        const value = s.slice(i + 1, i + 3);
        if (
          value.length < 2 ||
          !(TIME_SIGNATURES as readonly string[]).includes(`T${value}`)
        ) {
          fail(i, "invalid time signature");
        }
        currentTimeSignature = `T${value}` as TimeSignature;
        i += 2;
        if (!unit && cur.units.length === 0)
          cur.timeSignature = currentTimeSignature;
        break;
      }

      case "*": {
        i++;
        const letter = s[i];
        if (!letter || letter === " ") fail(i, "invalid section label");
        if (curSectional) cur.marks.push({ type: "section", letter });
        else pendingLabel = letter;
        break;
      }

      case "<": {
        const close = s.indexOf(">", i + 1);
        if (close === -1) fail(i, "unterminated text annotation");
        cur.marks.push({
          type: "text",
          text: s.slice(i + 1, close),
          trailing: hasChord(),
        });
        i = close;
        break;
      }

      case "x": {
        unit = null;
        const prev = measures[measures.length - 1];
        if (prev) {
          cur.units = prev.units.map(cloneUnit);
          cur.timeSignature = prev.timeSignature;
        }
        break;
      }

      case "r": {
        if (measures.length >= 2) {
          unit = null;
          const source = measures[measures.length - 2];
          measures.push({
            units: source.units.map(cloneUnit),
            marks: [],
            timeSignature: source.timeSignature,
            closeBar: "|",
          });
          const repeated = measures[measures.length - 2];
          cur.units = repeated.units.map(cloneUnit);
          cur.timeSignature = repeated.timeSignature;
          const nextBar = s.indexOf("|", i + 1);
          if (nextBar !== -1) i = nextBar;
        }
        break;
      }

      case "n":
        flushUnit();
        unit = { symbol: "", beats: 1, isNC: true };
        break;

      case ",":
        break;

      case "(":
        parenNext = true;
        break;

      case ")":
        break;

      default: {
        if (!ROOT_START.test(ch)) break;
        flushUnit();
        let nextUnit: ChordUnit;
        let root: string;
        if (ch === "W") {
          const prevMeasure = measures[measures.length - 1];
          const prev =
            cur.units[cur.units.length - 1] ??
            prevMeasure?.units[prevMeasure.units.length - 1];
          if (!prev) fail(i, "repeat chord without a previous chord");
          root = prev.symbol.slice(0, rootLength(prev.symbol));
          nextUnit = { symbol: prev.symbol, beats: 1 };
        } else {
          root = ch;
          const accidental = s[i + 1];
          if (accidental === "#" || accidental === "b") {
            root += accidental;
            i++;
          }
          nextUnit = { symbol: root, beats: 1 };
        }
        if (parenNext) {
          nextUnit.parenthesized = true;
          parenNext = false;
        }
        unit = nextUnit;

        // 质量：*…* 为自定义质量（symbol 存原文，不做 tonal 校验），
        // 否则经映射表转为标准记号（未映射项原样透传）
        const qStart = i + 1;
        if (s[qStart] === "*") {
          const qEnd = s.indexOf("*", qStart + 1);
          if (qEnd === -1) fail(qStart, "unterminated custom quality");
          unit.symbol = root + s.slice(qStart + 1, qEnd);
          i = qEnd;
        } else {
          let qStop = qStart;
          while (qStop < s.length && !QUALITY_STOP.has(s[qStop])) qStop++;
          const quality = s.slice(qStart, qStop);
          if (ch === "W") {
            // W 复制前和弦；仅当原为裸三和弦时才采纳 W 后跟随的质量
            if (quality && unit.symbol === root) unit.symbol = root + quality;
          } else {
            unit.symbol = root + (ASCII_TO_SYMBOL[quality] ?? quality);
          }
          i = qStop - 1;
        }

        // 斜线低音：/ + 音名 + 可选升降
        if (s[i + 1] === "/") {
          const bassStart = i + 2;
          const bass = s[bassStart];
          if (!bass) fail(i, "unterminated bass note");
          let bassEnd = bassStart;
          if (s[bassEnd + 1] === "#" || s[bassEnd + 1] === "b") bassEnd++;
          unit.bass = s.slice(bassStart, bassEnd + 1);
          i = bassEnd;
        }
        break;
      }
    }
    i++;
  }

  flushUnit();
  if (measureHasContent(cur)) {
    measures.push({ ...cur, closeBar: cur.closeBar ?? "|" });
  }
  return measures;
}

function serializeMark(mark: MeasureMark): string {
  switch (mark.type) {
    case "section":
      return `*${mark.letter ?? ""}`;
    case "segno":
      return "S";
    case "coda":
      return "Q";
    case "fermata":
      return "f";
    case "stop":
      return "U";
    case "text":
      return `<${mark.text ?? ""}>`;
  }
}

function unitToken(unit: ChordUnit): string {
  if (unit.isNC) return "n";
  let token = symbolToAscii(unit.symbol);
  if (unit.bass) token += `/${unit.bass}`;
  if (unit.push) token += "p";
  return unit.parenthesized ? `(${token})` : token;
}

export function serializeProgression(measures: Measure[]): string {
  const parts: string[] = [];
  for (const measure of measures) {
    let line = "";
    if (measure.openBar) line += measure.openBar;
    if (measure.ending) line += `N${measure.ending}`;
    for (const mark of measure.marks) {
      if (!mark.trailing) line += serializeMark(mark);
    }
    if (measure.timeSignature) line += measure.timeSignature;

    // 前一个和弦 token 是否以“裸根音+质量”结尾（其后直接跟根音字母会被吞进质量）
    let openToken = false;
    measure.units.forEach((unit, index) => {
      const token = unitToken(unit);
      if (index > 0 && openToken && TOKEN_START.test(token)) line += ",";
      line += token;
      const spaces = Math.max(0, (unit.beats ?? 1) - 1);
      line += " ".repeat(spaces);
      openToken =
        spaces === 0 &&
        /^[A-G]/.test(token) &&
        !unit.parenthesized &&
        !unit.isNC &&
        !unit.bass &&
        !unit.push &&
        !token.endsWith("*");
    });

    let trailingMarks = false;
    for (const mark of measure.marks) {
      if (mark.trailing) {
        if (!trailingMarks && openToken) line += " ";
        trailingMarks = true;
        line += serializeMark(mark);
      }
    }
    line += measure.closeBar ?? "|";
    parts.push(line);
  }
  return parts.join("");
}
