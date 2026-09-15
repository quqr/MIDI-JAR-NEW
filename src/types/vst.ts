export type ToneSource = "none" | "sampler" | "vst";
export interface ScannedPlugin {
  path: string;
  name: string;
  vendor: string;
  version: string;
  category: string;
  uid: string;
  audioInputs: number;
  audioOutputs: number;
  hasMidiInput: boolean;
  hasMidiOutput: boolean;
  hasGui: boolean;
}
export interface SkippedPlugin {
  path: string;
  reason: "crashed" | "timedOut" | "failed";
  detail: string | null;
}
export interface VstScanCache {
  paths: string[];
  plugins: ScannedPlugin[];
  skipped: SkippedPlugin[];
  error: string | null;
  scannedAt: number;
}
export interface VstStatusPayload {
  state: "empty" | "running" | "error";
  message: string | null;
}
export interface VstPluginInfo {
  path: string;
  name: string;
  vendor: string;
  editorOpen: boolean;
  audioRunning: boolean;
}
export interface VstSnapshot {
  status: VstStatusPayload;
  plugin: VstPluginInfo | null;
}
export interface VstScanProgress {
  phase: "started" | "done";
  count: number;
}
export interface VstPersistedState {
  selectedPluginPath: string | null;
  customScanPaths: string[];
  scannedAt: number | null;
}
