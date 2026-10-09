import { describe, expect, it } from "vitest";
import {
  countTunes,
  isLikelyTune,
  normalizeSource,
  stripHtmlTags,
} from "@/views/AbcNotation/abcSource";

const TUNE = "X:1\nT:T\nM:4/4\nK:C\nC D E F |\n";

describe("normalizeSource", () => {
  it("去 UTF-8 BOM（否则 abcjs 行号整体偏移）", () => {
    expect(normalizeSource("\uFEFFX:1\nK:C\n")).toBe("X:1\nK:C");
  });

  it("CRLF 与 CR 统一为 LF", () => {
    expect(normalizeSource("X:1\r\nK:C\rC|\r")).toBe("X:1\nK:C\nC|");
  });

  it("去尾随换行与空行", () => {
    expect(normalizeSource("X:1\nK:C\n\n\n")).toBe("X:1\nK:C");
  });

  it("不动正文内容", () => {
    expect(normalizeSource("X:1\n%中文注释 é\nK:C\n")).toContain("%中文注释 é");
  });

  it("空串安全", () => {
    expect(normalizeSource("")).toBe("");
  });
});

describe("isLikelyTune", () => {
  it("含 X: 字段时为真", () => {
    expect(isLikelyTune(TUNE)).toBe(true);
  });

  it("缺 X: 时为假", () => {
    expect(isLikelyTune("T:T\nK:C\nC|\n")).toBe(false);
  });

  it("X: 必须带值，单独的 X: 不算", () => {
    expect(isLikelyTune("X:\nK:C\n")).toBe(false);
  });

  it("只在行首匹配，行内不算", () => {
    expect(isLikelyTune("K:C\n% 注释提到 X:1\n")).toBe(false);
  });
});

describe("countTunes", () => {
  it("单首为 1", () => {
    expect(countTunes(TUNE)).toBe(1);
  });

  it("多首分别计数", () => {
    expect(countTunes(`${TUNE}\nX:2\nT:Second\nK:G\nG A B c|\n`)).toBe(2);
  });

  it("无曲头为 0", () => {
    expect(countTunes("K:C\nC|\n")).toBe(0);
  });
});

describe("stripHtmlTags", () => {
  it("剥掉 abcjs 警告里的富文本标签", () => {
    expect(stripHtmlTags('<span style="color:red">Unknown char</span>')).toBe(
      "Unknown char",
    );
  });

  it("无标签时原样去空白", () => {
    expect(stripHtmlTags("  plain  ")).toBe("plain");
  });
});
