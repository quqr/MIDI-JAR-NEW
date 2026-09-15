export interface MidiInputInfo {
  name: string;
  opened: boolean;
  connected: boolean;
  error: boolean;
}
export interface MidiOutputInfo {
  name: string;
  type: string;
  opened: boolean;
  connected: boolean;
  error: boolean;
}
export type MidiMessageCallback = (
  message: number[],
  timestamp: number,
  device: string,
) => void;
export type DeviceChangeCallback = () => void;
export type UnlistenFn = () => void;
export interface IMidiBackend {
  initialize(): Promise<void>;
  isSupported(): boolean;
  getInputs(): Promise<MidiInputInfo[]>;
  getOutputs(): Promise<MidiOutputInfo[]>;
  onMidiMessage(
    namespace: string,
    callback: MidiMessageCallback,
  ): Promise<UnlistenFn>;
  onInputsChange(callback: DeviceChangeCallback): UnlistenFn;
  onOutputsChange(callback: DeviceChangeCallback): UnlistenFn;
  refreshDevices(): Promise<void>;
  isVirtualPortSupported(): boolean;
  createVirtualInput(name: string): Promise<void>;
  createVirtualOutput(name: string): Promise<void>;
  deleteVirtualInput(name: string): Promise<void>;
  deleteVirtualOutput(name: string): Promise<void>;
  dispose(): void;
}
