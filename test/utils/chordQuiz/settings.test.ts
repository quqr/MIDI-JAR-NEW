import { beforeEach, describe, expect, it } from "vitest";
import {
  QUIZ_SETTINGS_KEY,
  quizSettingsPersisted,
  sanitizeQuizSettings,
} from "@/utils/chordQuiz/settings";
import { DEFAULT_QUIZ_SETTINGS } from "@/types";

beforeEach(() => {
  localStorage.clear();
});

describe("sanitizeQuizSettings", () => {
  it("非对象输入回落默认值", () => {
    expect(sanitizeQuizSettings(null)).toEqual(DEFAULT_QUIZ_SETTINGS);
    expect(sanitizeQuizSettings("x")).toEqual(DEFAULT_QUIZ_SETTINGS);
  });

  it("缺 questionType / progressionStyle 时补默认值", () => {
    const v = sanitizeQuizSettings({ difficulty: "expert" });
    expect(v.difficulty).toBe("expert");
    expect(v.questionType).toBe("recognition");
    expect(v.progressionStyle).toBe("mix");
  });

  it("非法枚举回落默认", () => {
    const v = sanitizeQuizSettings({
      questionType: "nope",
      difficulty: "hard",
      display: "x",
      keyboardRange: "xl",
      questionCount: 7,
    });
    expect(v.questionType).toBe("recognition");
    expect(v.difficulty).toBe("easy");
    expect(v.display).toBe("auto");
    expect(v.keyboardRange).toBe("medium");
    expect(v.questionCount).toBe(10);
  });

  it("非法 mode 被过滤，全部非法时回落默认", () => {
    expect(sanitizeQuizSettings({ modes: ["aural", "bogus"] }).modes).toEqual([
      "aural",
    ]);
    expect(sanitizeQuizSettings({ modes: ["bogus"] }).modes).toEqual([
      "visual",
    ]);
  });
});

describe("quizSettingsPersisted", () => {
  it("首次使用返回默认值", () => {
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("empty");
    expect(value).toEqual(DEFAULT_QUIZ_SETTINGS);
  });

  it("旧版裸对象保留既有偏好，并补上新字段", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({
        difficulty: "intermediate",
        modes: ["scrambled", "aural"],
        display: "notation",
        keyboardRange: "narrow",
        questionCount: 5,
      }),
    );
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("stored");
    expect(value.difficulty).toBe("intermediate");
    expect(value.modes).toEqual(["scrambled", "aural"]);
    expect(value.display).toBe("notation");
    expect(value.keyboardRange).toBe("narrow");
    expect(value.questionCount).toBe(5);
    expect(value.questionType).toBe("recognition");
    expect(value.progressionStyle).toBe("mix");
  });

  it("写入后可读回（信封格式）", () => {
    quizSettingsPersisted.save({
      ...DEFAULT_QUIZ_SETTINGS,
      questionType: "progression",
      progressionStyle: "jazz",
    });
    quizSettingsPersisted.flush();
    const raw = JSON.parse(
      localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(raw.v).toBe(1);
    const { value } = quizSettingsPersisted.load();
    expect(value.questionType).toBe("progression");
    expect(value.progressionStyle).toBe("jazz");
  });

  it("版本高于当前（降级运行）回落默认值", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({ v: 99, data: { difficulty: "expert" } }),
    );
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("reset");
    expect(value).toEqual(DEFAULT_QUIZ_SETTINGS);
  });

  it("损坏的 JSON 回落默认值而不抛异常", () => {
    localStorage.setItem(QUIZ_SETTINGS_KEY, "{not json");
    const { source } = quizSettingsPersisted.load();
    expect(source).toBe("reset");
  });
});
