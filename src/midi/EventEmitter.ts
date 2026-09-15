import { createLogger } from "@/utils/logger";
const logger = createLogger("EventEmitter");
type EventListener = (...args: any[]) => void;
export class EventEmitter {
  private listeners: Map<string, Set<EventListener>> = new Map();
  on(event: string, listener: EventListener): this {
    let listeners = this.listeners.get(event);
    if (!listeners) {
      listeners = new Set();
      this.listeners.set(event, listeners);
    }
    listeners.add(listener);
    return this;
  }
  off(event: string, listener: EventListener): this {
    const listeners = this.listeners.get(event);
    if (listeners) {
      listeners.delete(listener);
    }
    return this;
  }
  emit(event: string, ...args: any[]): boolean {
    const listeners = this.listeners.get(event);
    if (listeners) {
      listeners.forEach((listener) => {
        try {
          listener(...args);
        } catch (e) {
          logger.error(`Error in event listener for "${event}": ` + e);
        }
      });
      return true;
    }
    return false;
  }
  removeAllListeners(event?: string): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }
}
