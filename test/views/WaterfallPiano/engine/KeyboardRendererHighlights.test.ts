import { describe, expect, it } from "vitest";
import { KeyboardRenderer } from "@/views/WaterfallPiano/engine/KeyboardRenderer";

describe("KeyboardRenderer 语义高亮", () => {
  it("默认高亮为 active，可覆盖为 correct/wrong/missing", () => {
    const r = new KeyboardRenderer();
    r.highlightNote(60);
    r.highlightNote(62, "correct");
    r.highlightNote(64, "wrong");
    r.highlightNote(65, "missing");
    expect(r.getHighlightTone(60)).toBe("active");
    expect(r.getHighlightTone(62)).toBe("correct");
    expect(r.getHighlightTone(64)).toBe("wrong");
    expect(r.getHighlightTone(65)).toBe("missing");
    expect(r.getActiveNotes().sort((a, b) => a - b)).toEqual([60, 62, 64, 65]);
  });

  it("同音切换语义色会覆盖旧值，清除后不再返回", () => {
    const r = new KeyboardRenderer();
    r.highlightNote(60, "active");
    r.highlightNote(60, "correct");
    expect(r.getHighlightTone(60)).toBe("correct");
    r.clearHighlight(60);
    expect(r.getHighlightTone(60)).toBeUndefined();
    expect(r.getActiveNotes()).toEqual([]);
  });

  it("clearAllHighlights 清空所有语义组", () => {
    const r = new KeyboardRenderer();
    r.highlightNote(60, "correct");
    r.highlightNote(61, "wrong");
    r.highlightNote(62, "missing");
    r.clearAllHighlights();
    expect(r.getActiveNotes()).toEqual([]);
  });
});
