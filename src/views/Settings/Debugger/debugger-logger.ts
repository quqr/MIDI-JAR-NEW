import { ref } from "vue";
export type LogType = "info" | "warn" | "error" | "success";
export interface LogEntry {
  id: number;
  type: LogType;
  message: string;
  timestamp: string;
}
export class DebuggerLogger {
  private _logs: LogEntry[] = [];
  private nextId = 0;
  private maxLogs = 1000; // 最大日志数量，防止内存溢出
  readonly logVersion = ref(0);
  private notifyChange(): void {
    this.logVersion.value++;
  }
  private addLog(type: LogType, message: string): void {
    const entry: LogEntry = {
      id: this.nextId++,
      type,
      message,
      timestamp: new Date().toLocaleTimeString(),
    };
    this._logs.push(entry);
    if (this._logs.length > this.maxLogs) {
      this._logs = this._logs.slice(-this.maxLogs);
    }
    this.notifyChange();
  }
  info(message: string): void {
    this.addLog("info", message);
  }
  warn(message: string): void {
    this.addLog("warn", message);
  }
  error(message: string): void {
    this.addLog("error", message);
  }
  success(message: string): void {
    this.addLog("success", message);
  }
  filterByType(type: LogType | "all"): LogEntry[] {
    if (type === "all") {
      return [...this._logs];
    }
    return this._logs.filter((log) => log.type === type);
  }
  clearLogs(): void {
    this._logs = [];
    this.nextId = 0;
    this.notifyChange();
  }
  getAllLogs(): LogEntry[] {
    return [...this._logs];
  }
}
export const debuggerLogger = new DebuggerLogger();
