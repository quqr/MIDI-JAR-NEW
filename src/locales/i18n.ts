import { createI18n } from "vue-i18n";
import { getCurrentLocale } from "@/utils/utils";
import zh from "@/locales/zh.json";
import en from "@/locales/en.json";
function getStoredLocale(): "en" | "zh" | undefined {
  try {
    const raw = localStorage.getItem("midi-jar-settings");
    if (!raw) return undefined;
    const language = (JSON.parse(raw) as { general?: { language?: unknown } })
      .general?.language;
    return language === "en" || language === "zh" ? language : undefined;
  } catch {
    return undefined;
  }
}
export default createI18n({
  legacy: false,
  locale: getStoredLocale() ?? getCurrentLocale(),
  fallbackLocale: "en",
  globalInjection: true,
  messages: {
    zh,
    en,
  },
});
