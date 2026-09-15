import type {
  ScannedPlugin,
  SkippedPlugin,
  ToneSource,
  VstPluginInfo,
  VstStatusPayload,
} from "@/types/vst";
export interface VstStatusPanelProps {
  toneSource: ToneSource;
  toneSourceOptions: { value: ToneSource; label: string }[];
  status: VstStatusPayload;
  pluginInfo: VstPluginInfo | null;
  isLoading: boolean;
  hasSelection: boolean;
}
export interface VstPluginLibraryProps {
  plugins: ScannedPlugin[];
  selectedPluginPath: string | null;
  loadingPluginPath: string | null;
  isRunning: boolean;
  isScanning: boolean;
  scanError: string | null;
  loadError: { path: string; message: string } | null;
}
export interface VstScanSettingsProps {
  skipped: SkippedPlugin[];
  customScanPaths: string[];
  isAddingPath: boolean;
  formattedScannedAt: string;
}
