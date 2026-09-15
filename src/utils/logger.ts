import pino from "pino";
import { debuggerLogger } from "@/views/Settings/Debugger/debugger-logger";
const logger = pino({
  level: import.meta.env.DEV ? "debug" : "warn",
  browser: { asObject: false },
});
function stringifyArgs(args: unknown[]): string {
  return args
    .map((a) => {
      if (typeof a === "string") return a;
      if (a instanceof Error) return a.message || a.toString();
      try {
        return JSON.stringify(a);
      } catch {
        return String(a);
      }
    })
    .join(" ");
}
type DebuggerMethod = "info" | "warn" | "error";
const LEVEL_TO_DEBUGGER: Record<string, DebuggerMethod> = {
  debug: "info",
  trace: "info",
  info: "info",
  warn: "warn",
  error: "error",
  fatal: "error",
};
export function createLogger(tag: string) {
  const child = logger.child({ tag });
  const logMethods = ["debug", "trace", "info", "warn", "error", "fatal"];
  for (const method of logMethods) {
    const original = child[method as keyof typeof child] as (
      ...args: unknown[]
    ) => void;
    if (typeof original !== "function") continue;
    (child as any)[method] = (...args: unknown[]) => {
      original.apply(child, args);
      const message = `[${tag}] ${stringifyArgs(args)}`;
      const debugMethod = LEVEL_TO_DEBUGGER[method] || "info";
      debuggerLogger[debugMethod](message);
    };
  }
  return child;
}
export default logger;
