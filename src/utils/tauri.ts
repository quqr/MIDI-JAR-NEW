import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type {
  VstScanCache,
  VstScanProgress,
  VstSnapshot,
  VstStatusPayload,
} from "@/types/vst";
import type {
  ApiMidiInput,
  ApiMidiOutput,
  ApiMidiRoute,
  ApiMidiWire,
} from "@/types";
import type { DialogFilter } from "@/types/tauri";
let appWindow: ReturnType<typeof getCurrentWindow> | null = null;
function win(): ReturnType<typeof getCurrentWindow> {
  if (!appWindow) {
    appWindow = getCurrentWindow();
  }
  return appWindow;
}
export function isTauri(): boolean {
  const hasWindow = typeof window !== "undefined";
  const hasTauriInternals = hasWindow && "__TAURI_INTERNALS__" in window;
  const hasTauriGlobal = hasWindow && "__TAURI__" in window;
  return hasTauriInternals || hasTauriGlobal;
}
export function getTauriAPI(): NonNullable<Window["tauriAPI"]> {
  if (!isTauri()) {
    throw new Error("Not running in Tauri environment");
  }
  if (!window.tauriAPI) {
    throw new Error("tauriAPI is not available despite Tauri environment");
  }
  return window.tauriAPI;
}
export function runInTauri<T>(fn: () => T, fallback?: T): T | undefined {
  if (isTauri()) {
    return fn();
  }
  return fallback;
}
async function safeWindowAction<T>(
  action: string,
  fn: () => Promise<T>,
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[tauriAPI] window.${action} failed:`, e);
    return undefined;
  }
}
const tauriAPI = {
  on: <T>(channel: string, callback: (data?: T) => void) => {
    listen<T>(channel, (event) => {
      callback(event.payload);
    });
  },
  app: {
    quit: () => {
      safeWindowAction("close", () => win().close());
    },
    getVersion: () => invoke<string>("get_app_version"),
    getPlatform: () => invoke<string>("get_platform"),
  },
  window: {
    minimize: () => safeWindowAction("minimize", () => win().minimize()),
    maximize: () =>
      safeWindowAction("toggleMaximize", () => win().toggleMaximize()),
    close: () => safeWindowAction("close", () => win().close()),
    isMaximized: () =>
      safeWindowAction("isMaximized", () => win().isMaximized()) as Promise<
        boolean | undefined
      >,
    setAlwaysOnTop: (flag: boolean) =>
      invoke<boolean>("set_always_on_top", { flag }),
    onMaximizedChanged: (callback: (maximized: boolean) => void) => {
      listen("window:on-maximized-changed", (event) =>
        callback(event.payload as boolean),
      );
    },
    startDrag: () =>
      safeWindowAction("startDragging", () => win().startDragging()),
    setIgnoreMouseEvents: (
      ignore: boolean,
      _options?: { forward: boolean },
    ) => {
      win().setIgnoreCursorEvents(ignore);
    },
  },
  fileSystem: {
    openFileDialog: (filters?: DialogFilter[]) =>
      invoke<string[] | null>("open_file_dialog", { filters: filters ?? null }),
    openDirectoryDialog: () => invoke<string | null>("open_directory_dialog"),
    readFile: (filePath: string) => invoke<string>("read_file", { filePath }),
    readFileBytes: (filePath: string) =>
      invoke<number[]>("read_file_bytes", { filePath }),
    saveFileDialog: (fileName?: string, filters?: DialogFilter[]) =>
      invoke<string | null>("save_file_dialog", {
        fileName: fileName ?? null,
        filters: filters ?? null,
      }),
    writeTempFile: (data: ArrayBuffer | Uint8Array) =>
      invoke<string>("write_temp_file", new Uint8Array(data)),
    moveFile: (from: string, to: string) =>
      invoke<void>("move_file", { from, to }),
  },
  midi: {
    refreshDevices: () => {
      return invoke<void>("refresh_devices");
    },
    clearRoutes: () => {
      return invoke<void>("clear_routes");
    },
    addRoute: (route: ApiMidiRoute) => {
      return invoke<void>("add_route", { route });
    },
    deleteRoute: (route: ApiMidiRoute) => {
      return invoke<void>("delete_route", { route });
    },
    syncRoutes: (routes: ApiMidiRoute[]) => {
      return invoke<void>("sync_routes", { routes });
    },
    getInputs: () => {
      return invoke<ApiMidiInput[]>("get_inputs");
    },
    onInputs: (callback: (inputs: ApiMidiInput[]) => void) => {
      return listen<ApiMidiInput[]>("midi:inputs", (event) => {
        callback(event.payload);
      });
    },
    getOutputs: () => {
      return invoke<ApiMidiOutput[]>("get_outputs");
    },
    onOutputs: (callback: (outputs: ApiMidiOutput[]) => void) => {
      return listen<ApiMidiOutput[]>("midi:outputs", (event) => {
        callback(event.payload);
      });
    },
    getWires: () => {
      return invoke<ApiMidiWire[]>("get_wires");
    },
    onWires: (callback: (wires: ApiMidiWire[]) => void) => {
      return listen<ApiMidiWire[]>("midi:wires", (event) => {
        callback(event.payload);
      });
    },
    onLatency: (callback: (latency: number, device: string) => void) => {
      return listen<{ latency: number; device: string }>(
        "midi:activity",
        (event) => {
          callback(event.payload.latency, event.payload.device);
        },
      );
    },
    onMidiMessage: (
      namespace: string,
      callback: (message: number[], timestamp: number, device: string) => void,
    ) => {
      return listen<{ message: number[]; timestamp: number; device: string }>(
        `midi:message:${namespace}`,
        (event) => {
          const payload = event.payload;
          callback(payload.message, payload.timestamp, payload.device);
        },
      );
    },
    isVirtualPortSupported: () => {
      return invoke<boolean>("is_virtual_port_supported");
    },
    createVirtualInput: (name: string) => {
      return invoke<void>("create_virtual_input", { name });
    },
    createVirtualOutput: (name: string) => {
      return invoke<void>("create_virtual_output", { name });
    },
    deleteVirtualInput: (name: string) => {
      return invoke<void>("delete_virtual_input", { name });
    },
    deleteVirtualOutput: (name: string) => {
      return invoke<void>("delete_virtual_output", { name });
    },
  },
  shell: {
    openExternal: (url: string) => invoke<void>("open_external", { url }),
  },
  vst: {
    scan: () => invoke<VstScanCache>("scan_vst_plugins"),
    getScanCache: () => invoke<VstScanCache | null>("get_vst_scan_cache"),
    addScanPath: (path: string) =>
      invoke<string[]>("add_vst_scan_path", { path }),
    removeScanPath: (path: string) =>
      invoke<string[]>("remove_vst_scan_path", { path }),
    restoreScanPaths: (paths: string[]) =>
      invoke<string[]>("restore_vst_scan_paths", { paths }),
    load: (path: string, openEditor = true) =>
      invoke<void>("load_vst_plugin", { path, openEditor }),
    unload: () => invoke<void>("unload_vst_plugin"),
    sendMidi: (bytes: number[]) =>
      invoke<void>("send_vst_midi", { bytes: Array.from(bytes) }),
    openEditor: () => invoke<void>("open_vst_editor"),
    closeEditor: () => invoke<void>("close_vst_editor"),
    getStatus: () => invoke<VstSnapshot>("get_vst_status"),
    onStatus: (callback: (status: VstStatusPayload) => void) => {
      return listen<VstStatusPayload>("vst:status", (event) => {
        callback(event.payload);
      });
    },
    onScanProgress: (callback: (progress: VstScanProgress) => void) => {
      return listen<VstScanProgress>("vst:scan-progress", (event) => {
        callback(event.payload);
      });
    },
  },
};
let initialized = false;
function ensureInitialized(): void {
  if (initialized) return;
  initialized = true;
  if (isTauri() && !window.tauriAPI) {
    window.tauriAPI = tauriAPI;
  }
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", ensureInitialized);
  } else {
    ensureInitialized();
  }
}
export default tauriAPI;
