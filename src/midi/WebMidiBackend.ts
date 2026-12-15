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
import { createLogger } from "@/utils/logger";
const logger = createLogger("WebMidiBackend");
export class WebMidiBackend implements IMidiBackend {
  private midiAccess: MIDIAccess | null = null;
  private inputChangeCallbacks: MidiInputsCallback[] = [];
  private outputChangeCallbacks: MidiOutputsCallback[] = [];
  private wireChangeCallbacks: MidiWiresCallback[] = [];
  private messageCallbacks: Map<string, MidiMessageCallback[]> = new Map();
  private openedInputs: Map<string, MIDIInput> = new Map();
  async initialize(): Promise<void> {
    if (!this.isSupported()) {
      logger.warn("Web MIDI API not supported in this browser");
      return;
    }
    try {
      this.midiAccess = await navigator.requestMIDIAccess();
      this.midiAccess.onstatechange = () => {
        logger.info("MIDI device state changed");
        void this.notifyDeviceChange();
      };
      logger.info(
        `WebMidiBackend initialized: ${this.midiAccess.inputs.size} inputs, ${this.midiAccess.outputs.size} outputs`,
      );
    } catch (e) {
      logger.error(`Web MIDI API initialization failed: ${e}`);
    }
  }
  isSupported(): boolean {
    return typeof navigator !== "undefined" && "requestMIDIAccess" in navigator;
  }
  async getInputs(): Promise<MidiInputInfo[]> {
    if (!this.midiAccess) return [];
    const result: MidiInputInfo[] = [];
    for (const input of this.midiAccess.inputs.values()) {
      result.push({
        name: input.name ?? input.id,
        opened: input.connection === "open",
        connected: input.state === "connected",
        error: false,
      });
    }
    return result;
  }
  async getOutputs(): Promise<MidiOutputInfo[]> {
    if (!this.midiAccess) return [];
    const result: MidiOutputInfo[] = [];
    for (const output of this.midiAccess.outputs.values()) {
      result.push({
        name: output.name ?? output.id,
        type: "physical",
        opened: output.connection === "open",
        connected: output.state === "connected",
        error: false,
      });
    }
    return result;
  }
  async onMidiMessage(
    namespace: string,
    callback: MidiMessageCallback,
  ): Promise<UnlistenFn> {
    if (!this.midiAccess) return () => {};
    const callbacks = this.messageCallbacks.get(namespace) || [];
    callbacks.push(callback);
    this.messageCallbacks.set(namespace, callbacks);
    if (namespace !== "internal") {
      await this.openAllInputs(namespace);
    }
    return () => {
      const cbs = this.messageCallbacks.get(namespace);
      if (cbs) {
        const idx = cbs.indexOf(callback);
        if (idx >= 0) cbs.splice(idx, 1);
        if (cbs.length === 0) {
          this.messageCallbacks.delete(namespace);
        }
      }
    };
  }
  onInputsChange(callback: MidiInputsCallback): UnlistenFn {
    this.inputChangeCallbacks.push(callback);
    return () => {
      const idx = this.inputChangeCallbacks.indexOf(callback);
      if (idx >= 0) this.inputChangeCallbacks.splice(idx, 1);
    };
  }
  onOutputsChange(callback: MidiOutputsCallback): UnlistenFn {
    this.outputChangeCallbacks.push(callback);
    return () => {
      const idx = this.outputChangeCallbacks.indexOf(callback);
      if (idx >= 0) this.outputChangeCallbacks.splice(idx, 1);
    };
  }
  onWiresChange(callback: MidiWiresCallback): UnlistenFn {
    this.wireChangeCallbacks.push(callback);
    return () => {
      const idx = this.wireChangeCallbacks.indexOf(callback);
      if (idx >= 0) this.wireChangeCallbacks.splice(idx, 1);
    };
  }
  /**
   * Web MIDI 没有 patchbay 概念：设备直连，路由图恒为空。
   * 提供空实现而非抛错，使调用方无需区分平台。
   */
  async getWires(): Promise<MidiWire[]> {
    return [];
  }
  async syncRoutes(_routes: MidiRoute[]): Promise<void> {
    logger.info("MIDI routing graph is desktop-only, syncRoutes ignored");
  }
  async clearRoutes(): Promise<void> {}
  async refreshDevices(): Promise<void> {}
  isVirtualPortSupported(): boolean {
    return false;
  }
  async createVirtualInput(_name: string): Promise<void> {
    logger.warn("Virtual ports not supported in Web MIDI API");
  }
  async createVirtualOutput(_name: string): Promise<void> {
    logger.warn("Virtual ports not supported in Web MIDI API");
  }
  async deleteVirtualInput(_name: string): Promise<void> {
    logger.warn("Virtual ports not supported in Web MIDI API");
  }
  async deleteVirtualOutput(_name: string): Promise<void> {
    logger.warn("Virtual ports not supported in Web MIDI API");
  }
  dispose(): void {
    for (const input of this.openedInputs.values()) {
      input.onmidimessage = null;
      input.close().catch(() => {});
    }
    this.openedInputs.clear();
    if (this.midiAccess) {
      this.midiAccess.onstatechange = null;
      this.midiAccess = null;
    }
    this.inputChangeCallbacks = [];
    this.outputChangeCallbacks = [];
    this.wireChangeCallbacks = [];
    this.messageCallbacks.clear();
    logger.info("WebMidiBackend disposed");
  }
  private async notifyDeviceChange(): Promise<void> {
    try {
      if (this.inputChangeCallbacks.length > 0) {
        const inputs = await this.getInputs();
        for (const cb of this.inputChangeCallbacks) cb(inputs);
      }
      if (this.outputChangeCallbacks.length > 0) {
        const outputs = await this.getOutputs();
        for (const cb of this.outputChangeCallbacks) cb(outputs);
      }
      for (const cb of this.wireChangeCallbacks) cb([]);
    } catch (e) {
      logger.error(`设备变更通知失败: ${e}`);
    }
  }
  private async openAllInputs(namespace: string): Promise<void> {
    if (!this.midiAccess) return;
    for (const [id, input] of this.midiAccess.inputs) {
      if (input.state !== "connected" || this.openedInputs.has(id)) continue;
      try {
        input.onmidimessage = (e: MIDIMessageEvent) => {
          if (!e.data) return;
          const message = Array.from(e.data as Uint8Array);
          const timestamp = e.timeStamp;
          const midiTarget = e.target as MIDIInput | null;
          const device = midiTarget?.name ?? midiTarget?.id ?? "unknown";
          const callbacks = this.messageCallbacks.get(namespace);
          if (callbacks) {
            for (const cb of callbacks) {
              cb(message, timestamp, device);
            }
          }
        };
        await input.open();
        this.openedInputs.set(id, input);
      } catch (e) {
        logger.error(`Failed to open MIDI input ${input.name}: ${e}`);
      }
    }
  }
}
