import { createI18n } from "vue-i18n";
import { getCurrentLocale } from "@/utils/utils";
import zh from "@/locales/zh.json";
import en from "@/locales/en.json";
function getStoredLocale(): "en" | "zh" | undefined {
  try {
    const raw = localStorage.getItem("midi-jar-settings");
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as {
      data?: { general?: { language?: unknown } };
      general?: { language?: unknown };
    };
    // 设置走统一持久化信封 { v, data }；历史格式是裸对象，两者都要认
    const payload = parsed.data ?? parsed;
    const language = payload.general?.language;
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
