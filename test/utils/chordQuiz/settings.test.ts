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

  it("缺 mode / progressionStyle 时补默认值", () => {
    const v = sanitizeQuizSettings({ difficulty: "expert" });
    expect(v.difficulty).toBe("expert");
    expect(v.mode).toBe("smart");
    expect(v.progressionStyle).toBe("mix");
    expect(v.includeLongProgressions).toBe(false);
    expect(v.adaptivePractice).toBe(true);
    expect(v.questionCount).toBe(20);
  });

  it("非法枚举回落默认", () => {
    const v = sanitizeQuizSettings({
      mode: "nope",
      questionType: "nope",
      difficulty: "hard",
      display: "x",
      keyboardRange: "xl",
      questionCount: 7,
      includeLongProgressions: "yes",
      adaptivePractice: 0,
    });
    expect(v.mode).toBe("smart");
    expect(v.difficulty).toBe("easy");
    expect(v.display).toBe("auto");
    expect(v.keyboardRange).toBe("medium");
    expect(v.questionCount).toBe(20);
    expect(v.includeLongProgressions).toBe(false);
    expect(v.adaptivePractice).toBe(true);
  });

  it("旧 questionType 迁移：construction → notes，其余保留", () => {
    expect(sanitizeQuizSettings({ questionType: "construction" }).mode).toBe(
      "notes",
    );
    expect(sanitizeQuizSettings({ questionType: "progression" }).mode).toBe(
      "progression",
    );
    expect(sanitizeQuizSettings({ questionType: "recognition" }).mode).toBe(
      "recognition",
    );
  });

  it("新字段 mode 优先于旧 questionType", () => {
    const v = sanitizeQuizSettings({
      mode: "omit",
      questionType: "construction",
    });
    expect(v.mode).toBe("omit");
  });

  it("旧题量 5 迁移为 10，其余合法值保留，非法回落 20", () => {
    expect(sanitizeQuizSettings({ questionCount: 5 }).questionCount).toBe(10);
    expect(sanitizeQuizSettings({ questionCount: 30 }).questionCount).toBe(30);
    expect(sanitizeQuizSettings({ questionCount: "unlimited" }).questionCount).toBe(
      "unlimited",
    );
    expect(sanitizeQuizSettings({ questionCount: 40 }).questionCount).toBe(20);
  });

  it("非法 modes 被过滤，全部非法时回落默认", () => {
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

  it("旧版裸对象保留既有偏好，并迁移 questionType / 题量", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({
        questionType: "construction",
        difficulty: "intermediate",
        modes: ["scrambled", "aural"],
        display: "notation",
        keyboardRange: "narrow",
        questionCount: 5,
      }),
    );
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("migrated");
    expect(value.mode).toBe("notes");
    expect(value.difficulty).toBe("intermediate");
    expect(value.modes).toEqual(["scrambled", "aural"]);
    expect(value.display).toBe("notation");
    expect(value.keyboardRange).toBe("narrow");
    expect(value.questionCount).toBe(10);
    expect(value.progressionStyle).toBe("mix");
    expect(value.adaptivePractice).toBe(true);
    // 迁移后回写为 v2 信封，且不再保留 questionType
    const raw = JSON.parse(
      localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}",
    ) as { v?: number; data?: Record<string, unknown> };
    expect(raw.v).toBe(2);
    expect(raw.data?.questionType).toBeUndefined();
    expect(raw.data?.mode).toBe("notes");
  });

  it("v1 信封执行迁移", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({
        v: 1,
        data: {
          questionType: "progression",
          progressionStyle: "jazz",
          questionCount: 5,
          difficulty: "expert",
        },
      }),
    );
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("migrated");
    expect(value.mode).toBe("progression");
    expect(value.progressionStyle).toBe("jazz");
    expect(value.questionCount).toBe(10);
    expect(value.difficulty).toBe("expert");
  });

  it("写入后可读回（信封 v2）", () => {
    quizSettingsPersisted.save({
      ...DEFAULT_QUIZ_SETTINGS,
      mode: "progression",
      progressionStyle: "jazz",
      includeLongProgressions: true,
      adaptivePractice: false,
    });
    quizSettingsPersisted.flush();
    const raw = JSON.parse(
      localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(raw.v).toBe(2);
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("stored");
    expect(value.mode).toBe("progression");
    expect(value.progressionStyle).toBe("jazz");
    expect(value.includeLongProgressions).toBe(true);
    expect(value.adaptivePractice).toBe(false);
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
