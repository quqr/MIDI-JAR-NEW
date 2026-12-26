import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";
import router from "./router";
import i18n from "@/locales/i18n";
import "@/styles/tailwind.css";
import "@fontsource-variable/jetbrains-mono";
import { createLogger } from "@/utils/logger";
import { isTauri } from "@/utils/tauri";
import tauriAPI from "@/utils/tauri";
import { initPlatformDetection } from "@/utils/platform";
import { initRustLogListener } from "@/composables/useDebuggerLogs";
import { useBrowserSupport } from "@/composables/useBrowserSupport";
import { installPersistenceFlush } from "@/helpers/persistenceLifecycle";
import { vMagic } from "@/directives";
import { registerBuiltinSettingsWidgets } from "@/components/Settings/builtinWidgets";
const logger = createLogger("Main");
const app = createApp(App);
const pinia = createPinia();
app.use(pinia).use(router).use(i18n);
app.directive("magic", vMagic);

async function initializeMidi() {
  try {
    logger.info("应用初始化开始...");
    if (!isTauri()) {
      const { isMidiSupported } = useBrowserSupport();
      if (!isMidiSupported.value) {
        logger.warn("当前浏览器不支持 Web MIDI API，部分功能将不可用");
      }
    }
    // MIDI 后端与路由 store 首屏不必阻塞：按需拆包，首屏挂载后再初始化
    const [{ createMidiBackend }, { useMidiRoutingStore }] = await Promise.all([
      import("@/midi/backend"),
      import("@/stores/midiRouting"),
    ]);
    const backend = createMidiBackend();
    await backend.initialize();
    const routingStore = useMidiRoutingStore(pinia);
    await routingStore.initialize();
    logger.info("应用初始化完成");
  } catch (error) {
    logger.error({ err: error }, "MIDI 初始化失败");
  }
}

function scheduleIdle(task: () => void): void {
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(() => task(), { timeout: 2000 });
  } else {
    window.setTimeout(task, 0);
  }
}

if (isTauri()) {
  logger.info("检测到 Tauri 环境");
  if (!window.tauriAPI) {
    window.tauriAPI = tauriAPI;
  }
  void initRustLogListener();
}
void initPlatformDetection();
installPersistenceFlush();
registerBuiltinSettingsWidgets();
app.mount("#app");
scheduleIdle(() => void initializeMidi());
