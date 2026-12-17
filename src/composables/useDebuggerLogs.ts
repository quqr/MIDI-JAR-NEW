import { isTauri } from "@/utils/tauri";
export async function initRustLogListener(): Promise<void> {
  if (!isTauri()) {
    return;
  }
  const [{ listen }, { debuggerLogger }] = await Promise.all([
    import("@tauri-apps/api/event"),
    import("@/views/Settings/Debugger/debugger-logger"),
  ]);
  const unlisten = await listen<string>("rust:log", (event) => {
    try {
      const logData = JSON.parse(event.payload);
      const { level, message, module } = logData;
      const formattedMessage = module
        ? `[Rust/${module}] ${message}`
        : `[Rust] ${message}`;
      switch (level.toLowerCase()) {
        case "error":
          debuggerLogger.error(formattedMessage);
          break;
        case "warn":
          debuggerLogger.warn(formattedMessage);
          break;
        default:
          debuggerLogger.info(formattedMessage);
      }
    } catch {
      debuggerLogger.info(`[Rust] ${event.payload}`);
    }
  });
  window.addEventListener("beforeunload", () => {
    unlisten();
  });
}
