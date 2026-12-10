import type { MidiInput, MidiOutput, MidiRoute, MidiWire } from "@/types/midi";

/** 设备快照形态与领域类型同源，避免第三份重复定义 */
export type MidiInputInfo = MidiInput;
export type MidiOutputInfo = MidiOutput;

export type MidiMessageCallback = (
  message: number[],
  timestamp: number,
  device: string,
) => void;

export type DeviceListCallback<T> = (devices: T[]) => void;
export type MidiInputsCallback = DeviceListCallback<MidiInputInfo>;
export type MidiOutputsCallback = DeviceListCallback<MidiOutputInfo>;
export type MidiWiresCallback = DeviceListCallback<MidiWire>;

export type UnlistenFn = () => void;

/**
 * MIDI 能力面。Tauri 与 Web 两个实现共用此契约：
 * 平台不支持的项（虚拟端口、路由图）在实现里退化为 no-op 或 false，
 * 调用方无需再写 `isTauri()` 分支。
 */
export interface IMidiBackend {
  initialize(): Promise<void>;
  isSupported(): boolean;

  getInputs(): Promise<MidiInputInfo[]>;
  getOutputs(): Promise<MidiOutputInfo[]>;
  getWires(): Promise<MidiWire[]>;

  onMidiMessage(
    namespace: string,
    callback: MidiMessageCallback,
  ): Promise<UnlistenFn>;
  /** 设备变更回调携带最新快照，订阅方无需在回调里再拉一次设备列表 */
  onInputsChange(callback: MidiInputsCallback): UnlistenFn;
  onOutputsChange(callback: MidiOutputsCallback): UnlistenFn;
  onWiresChange(callback: MidiWiresCallback): UnlistenFn;

  refreshDevices(): Promise<void>;

  /** 路由图仅桌面端有实体；Web 实现为空操作 */
  syncRoutes(routes: MidiRoute[]): Promise<void>;
  clearRoutes(): Promise<void>;

  isVirtualPortSupported(): boolean;
  createVirtualInput(name: string): Promise<void>;
  createVirtualOutput(name: string): Promise<void>;
  deleteVirtualInput(name: string): Promise<void>;
  deleteVirtualOutput(name: string): Promise<void>;

  dispose(): void;
}
