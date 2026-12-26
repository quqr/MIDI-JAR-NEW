import type { SettingsPageSchema } from "@/components/Settings/pageSchema";
import {
  DIFFICULTY_OPTIONS,
  NOTES_DISPLAY_OPTIONS,
  PRACTICE_MODE_OPTIONS,
  PROGRESSION_STYLE_OPTIONS,
  QUESTION_COUNT_OPTIONS,
  RANGE_OPTIONS,
} from "@/views/ChordQuiz/constants";

/** 「练习设置」页 schema：与 ChordQuiz 共享同一份 quiz 设置域 */
export const quizPageSchema: SettingsPageSchema = {
  id: "quiz",
  sections: [
    {
      id: "practice",
      titleKey: "settings.quizSettings.sectionPractice",
      icon: "quiz",
      fields: [
        {
          key: "mode",
          path: "quiz.mode",
          control: "select",
          labelKey: "mode",
          options: PRACTICE_MODE_OPTIONS.map((value) => ({
            value,
            label: "",
            labelKey: `quiz.type.${value}`,
          })),
        },
        {
          key: "difficulty",
          path: "quiz.difficulty",
          control: "select",
          labelKey: "difficulty",
          descriptionKey: "difficultyHint",
          options: DIFFICULTY_OPTIONS.map((value) => ({
            value,
            label: "",
            labelKey: `quiz.difficulty.${value}`,
          })),
        },
        {
          key: "notesDisplay",
          path: "quiz.notesDisplay",
          control: "select",
          labelKey: "notesDisplay",
          options: NOTES_DISPLAY_OPTIONS.map((value) => ({
            value,
            label: "",
            labelKey: `quiz.notesDisplay.${value}`,
          })),
          visibleWhen: (model) =>
            model.mode === "notes" || model.mode === "mixed",
        },
        {
          key: "progressionStyle",
          path: "quiz.progressionStyle",
          control: "select",
          labelKey: "progressionStyle",
          descriptionKey: "progressionStyleHint",
          options: PROGRESSION_STYLE_OPTIONS.map((value) => ({
            value,
            label: "",
            labelKey: `quiz.progression.styles.${value}`,
          })),
          visibleWhen: (model) => model.mode === "progression",
        },
        {
          key: "includeLongProgressions",
          path: "quiz.includeLongProgressions",
          control: "toggle",
          labelKey: "includeLongProgressions",
          descriptionKey: "includeLongProgressionsHint",
          visibleWhen: (model) => model.mode === "progression",
        },
        {
          key: "questionCount",
          path: "quiz.questionCount",
          control: "select",
          labelKey: "questionCount",
          valueType: "number",
          options: QUESTION_COUNT_OPTIONS.map((value) => ({
            value,
            label: value === "unlimited" ? "" : String(value),
            ...(value === "unlimited"
              ? { labelKey: "settings.quizSettings.questionCountUnlimited" }
              : {}),
          })),
        },
      ],
    },
    {
      id: "display",
      titleKey: "settings.quizSettings.sectionDisplay",
      icon: "keyboard",
      fields: [
        {
          key: "keyboardRange",
          path: "quiz.keyboardRange",
          control: "select",
          labelKey: "keyboardRange",
          options: RANGE_OPTIONS.map((value) => ({
            value,
            label: "",
            labelKey: `quiz.keyboardRange.${value}`,
          })),
        },
        {
          key: "showPiano",
          path: "quiz.showPiano",
          control: "toggle",
          labelKey: "showPiano",
          descriptionKey: "showPianoHint",
        },
        {
          key: "showIntervals",
          path: "quiz.showIntervals",
          control: "toggle",
          labelKey: "showIntervals",
          descriptionKey: "showIntervalsHint",
        },
      ],
    },
  ],
};
