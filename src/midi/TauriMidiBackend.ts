import type {
  IMidiBackend,
  MidiInputInfo,
  MidiOutputInfo,
  MidiMessageCallback,
  MidiInputsCallback,
  MidiOutputsCallback,
  MidiWiresCallback,
  UnlistenFn,
} from "./IMidiBackend";
import type { MidiRoute, MidiWire } from "@/types/midi";
import { isTauri, getTauriAPI } from "@/utils/tauri";
import { createLogger } from "@/utils/logger";

const logger = createLogger("TauriMidiBackend");

/** 把 Promise<UnlistenFn> 收敛成同步 UnlistenFn；订阅未落地前就解绑也能正确收尾 */
function toUnlisten(promise: Promise<UnlistenFn>): UnlistenFn {
  let stopped = false;
  void promise
    .then((fn) => {
      if (stopped) fn();
    })
    .catch((e: unknown) => logger.error(`订阅设备事件失败: ${e}`));
  return () => {
    stopped = true;
    void promise.then((fn) => fn()).catch(() => {});
  };
}

export class TauriMidiBackend implements IMidiBackend {
  private inputListeners: UnlistenFn[] = [];
  private outputListeners: UnlistenFn[] = [];
  private wireListeners: UnlistenFn[] = [];
  private messageListeners: UnlistenFn[] = [];

  async initialize(): Promise<void> {
    if (!isTauri()) {
      logger.warn("Not in Tauri environment, initialization skipped");
      return;
    }
    logger.info("TauriMidiBackend initialized");
  }

  isSupported(): boolean {
    return isTauri();
  }

  async getInputs(): Promise<MidiInputInfo[]> {
    if (!isTauri()) return [];
    return await getTauriAPI().midi.getInputs();
  }

  async getOutputs(): Promise<MidiOutputInfo[]> {
    if (!isTauri()) return [];
    return await getTauriAPI().midi.getOutputs();
  }

  async getWires(): Promise<MidiWire[]> {
    if (!isTauri()) return [];
    return await getTauriAPI().midi.getWires();
  }

  async onMidiMessage(
    namespace: string,
    callback: MidiMessageCallback,
  ): Promise<UnlistenFn> {
    if (!isTauri()) {
      return () => {};
    }
    const unlisten = await getTauriAPI().midi.onMidiMessage(
      namespace,
      callback,
    );
    this.messageListeners.push(unlisten);
    return unlisten;
  }

  onInputsChange(callback: MidiInputsCallback): UnlistenFn {
    if (!isTauri()) return () => {};
    const unlisten = toUnlisten(
      getTauriAPI().midi.onInputs((inputs) => callback(inputs)),
    );
    this.inputListeners.push(unlisten);
    return unlisten;
  }

  onOutputsChange(callback: MidiOutputsCallback): UnlistenFn {
    if (!isTauri()) return () => {};
    const unlisten = toUnlisten(
      getTauriAPI().midi.onOutputs((outputs) => callback(outputs)),
    );
    this.outputListeners.push(unlisten);
    return unlisten;
  }

  onWiresChange(callback: MidiWiresCallback): UnlistenFn {
    if (!isTauri()) return () => {};
    const unlisten = toUnlisten(
      getTauriAPI().midi.onWires((wires) => callback(wires)),
    );
    this.wireListeners.push(unlisten);
    return unlisten;
  }

  async refreshDevices(): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.refreshDevices();
  }

  async syncRoutes(routes: MidiRoute[]): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.syncRoutes(routes);
  }

  async clearRoutes(): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.clearRoutes();
  }

  isVirtualPortSupported(): boolean {
    if (!isTauri()) return false;
    return true;
  }

  async createVirtualInput(name: string): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.createVirtualInput(name);
  }

  async createVirtualOutput(name: string): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.createVirtualOutput(name);
  }

  async deleteVirtualInput(name: string): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.deleteVirtualInput(name);
  }

  async deleteVirtualOutput(name: string): Promise<void> {
    if (!isTauri()) return;
    await getTauriAPI().midi.deleteVirtualOutput(name);
  }

  dispose(): void {
    for (const fn of this.inputListeners) fn();
    for (const fn of this.outputListeners) fn();
    for (const fn of this.wireListeners) fn();
    for (const fn of this.messageListeners) fn();
    this.inputListeners = [];
    this.outputListeners = [];
    this.wireListeners = [];
    this.messageListeners = [];
    logger.info("TauriMidiBackend disposed");
  }
}
