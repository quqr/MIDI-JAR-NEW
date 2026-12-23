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

  it("缺 mode / notesDisplay / progressionStyle 时补默认值", () => {
    const v = sanitizeQuizSettings({ difficulty: "expert" });
    expect(v.difficulty).toBe("expert");
    expect(v.mode).toBe("mixed");
    expect(v.notesDisplay).toBe("name");
    expect(v.progressionStyle).toBe("mix");
    expect(v.showPiano).toBe(true);
    expect(v.showIntervals).toBe(false);
    expect(v.includeLongProgressions).toBe(false);
    expect(v.questionCount).toBe(20);
  });

  it("非法枚举回落默认", () => {
    const v = sanitizeQuizSettings({
      mode: "nope",
      questionType: "nope",
      difficulty: "hard",
      notesDisplay: "x",
      keyboardRange: "xl",
      questionCount: 7,
      showPiano: "no",
      showIntervals: 1,
      includeLongProgressions: "yes",
    });
    expect(v.mode).toBe("mixed");
    expect(v.difficulty).toBe("easy");
    expect(v.notesDisplay).toBe("name");
    expect(v.keyboardRange).toBe("medium");
    expect(v.questionCount).toBe(20);
    expect(v.showPiano).toBe(true);
    expect(v.showIntervals).toBe(false);
    expect(v.includeLongProgressions).toBe(false);
  });

  it("showPiano=false 被保留", () => {
    expect(sanitizeQuizSettings({ showPiano: false }).showPiano).toBe(false);
  });

  it("showIntervals=true 被保留", () => {
    expect(sanitizeQuizSettings({ showIntervals: true }).showIntervals).toBe(
      true,
    );
  });

  it("旧 questionType 迁移：construction → notes；recognition → notes + 仅听辨", () => {
    expect(sanitizeQuizSettings({ questionType: "construction" }).mode).toBe(
      "notes",
    );
    expect(sanitizeQuizSettings({ questionType: "progression" }).mode).toBe(
      "progression",
    );
    const rec = sanitizeQuizSettings({ questionType: "recognition" });
    expect(rec.mode).toBe("notes");
    expect(rec.notesDisplay).toBe("aural");
  });

  it("旧 recognition 模式迁移为 notes + 仅听辨", () => {
    const v = sanitizeQuizSettings({ mode: "recognition" });
    expect(v.mode).toBe("notes");
    expect(v.notesDisplay).toBe("aural");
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
    expect(
      sanitizeQuizSettings({ questionCount: "unlimited" }).questionCount,
    ).toBe("unlimited");
    expect(sanitizeQuizSettings({ questionCount: 40 }).questionCount).toBe(20);
  });

  it("已移除的 modes / display 字段被丢弃", () => {
    const v = sanitizeQuizSettings({
      mode: "notes",
      modes: ["aural"],
      display: "notation",
    });
    expect("modes" in v).toBe(false);
    expect("display" in v).toBe(false);
  });
});

describe("quizSettingsPersisted", () => {
  it("首次使用返回默认值", () => {
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("empty");
    expect(value).toEqual(DEFAULT_QUIZ_SETTINGS);
  });

  it("旧版裸对象保留既有偏好，并迁移 questionType / 题量 / 移除旧字段", () => {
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
    expect(value.notesDisplay).toBe("name");
    expect(value.difficulty).toBe("intermediate");
    expect(value.showPiano).toBe(true);
    expect("modes" in value).toBe(false);
    expect("display" in value).toBe(false);
    expect(value.keyboardRange).toBe("narrow");
    expect(value.questionCount).toBe(10);
    expect(value.progressionStyle).toBe("mix");
    // 迁移后回写为 v3 信封，且不再保留 questionType / modes / display
    const raw = JSON.parse(localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}") as {
      v?: number;
      data?: Record<string, unknown>;
    };
    expect(raw.v).toBe(3);
    expect(raw.data?.questionType).toBeUndefined();
    expect(raw.data?.modes).toBeUndefined();
    expect(raw.data?.display).toBeUndefined();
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

  it("v2 信封中的 recognition 模式迁移为 notes + 仅听辨", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({
        v: 2,
        data: {
          mode: "recognition",
          difficulty: "easy",
          modes: ["visual"],
          display: "auto",
          keyboardRange: "wide",
          questionCount: 20,
        },
      }),
    );
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("migrated");
    expect(value.mode).toBe("notes");
    expect(value.notesDisplay).toBe("aural");
    expect(value.keyboardRange).toBe("wide");
    const raw = JSON.parse(localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}") as {
      v?: number;
      data?: Record<string, unknown>;
    };
    expect(raw.v).toBe(3);
    expect(raw.data?.modes).toBeUndefined();
    expect(raw.data?.display).toBeUndefined();
  });

  it("写入后可读回（信封 v3）", () => {
    quizSettingsPersisted.save({
      ...DEFAULT_QUIZ_SETTINGS,
      mode: "progression",
      notesDisplay: "aural",
      showPiano: false,
      showIntervals: true,
      progressionStyle: "jazz",
      includeLongProgressions: true,
    });
    quizSettingsPersisted.flush();
    const raw = JSON.parse(
      localStorage.getItem(QUIZ_SETTINGS_KEY) ?? "{}",
    ) as Record<string, unknown>;
    expect(raw.v).toBe(3);
    const { value, source } = quizSettingsPersisted.load();
    expect(source).toBe("stored");
    expect(value.mode).toBe("progression");
    expect(value.notesDisplay).toBe("aural");
    expect(value.showPiano).toBe(false);
    expect(value.showIntervals).toBe(true);
    expect(value.progressionStyle).toBe("jazz");
    expect(value.includeLongProgressions).toBe(true);
  });

  it("旧 smart 模式迁移为 mixed，并丢弃自适应开关", () => {
    localStorage.setItem(
      QUIZ_SETTINGS_KEY,
      JSON.stringify({
        v: 3,
        data: {
          ...DEFAULT_QUIZ_SETTINGS,
          mode: "smart",
          adaptivePractice: true,
        },
      }),
    );
    const { value } = quizSettingsPersisted.load();
    expect(value.mode).toBe("mixed");
    expect("adaptivePractice" in value).toBe(false);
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
