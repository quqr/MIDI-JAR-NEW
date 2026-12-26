import { defineStore } from "pinia";
import { ref, computed, watch } from "vue";
import { getTauriAPI, isTauri } from "@/utils/tauri";
import { loadFromStorage, saveToStorage } from "@/helpers/storage";
import { createLogger } from "@/utils/logger";
import { pianoSamplerState } from "@/services/piano/pianoSampler";
import type {
  ScannedPlugin,
  SkippedPlugin,
  ToneSource,
  VstPersistedState,
  VstPluginInfo,
  VstStatusPayload,
} from "@/types/vst";
const VST_STORAGE_KEY = "midi-jar-vst-state";
const TONE_SOURCE_STORAGE_KEY = "midi-jar-tone-source";
const LEGACY_SAMPLER_STATE_KEY = "midi-jar-sampler-state";
const logger = createLogger("vst");
function readStoredToneSource(): string | null {
  const stored = loadFromStorage<unknown>({
    key: TONE_SOURCE_STORAGE_KEY,
    defaultValue: null,
  });
  if (typeof stored === "string") return stored;
  if (stored && typeof stored === "object" && "toneSource" in stored) {
    const value = (stored as { toneSource?: unknown }).toneSource;
    return typeof value === "string" ? value : null;
  }
  return null;
}
interface LegacySamplerState {
  toneSource?: string;
  soundEnabled?: boolean;
}
function loadLegacySamplerState(): LegacySamplerState {
  return loadFromStorage<LegacySamplerState>({
    key: LEGACY_SAMPLER_STATE_KEY,
    defaultValue: {},
  });
}
function cleanupLegacySamplerState(): void {
  try {
    localStorage.removeItem(LEGACY_SAMPLER_STATE_KEY);
    localStorage.removeItem("midi-jar-sampler-cached-instruments");
  } catch {
    // 旧版本遗留键清理失败不影响当前音源状态读取
  }
}
function loadToneSource(legacy: LegacySamplerState): ToneSource {
  const stored = readStoredToneSource();
  if (stored === "piano" || stored === "vst") return stored;
  // 旧版本的默认值 "none" 无法与主动静音区分，统一迁移为默认的钢琴采样
  if (stored === "none") return "piano";
  // 从旧 sampler store 迁移（"sampler" 音源已随采样器移除，归为 piano）
  return legacy.toneSource === "vst" ? "vst" : "piano";
}
function loadSoundEnabled(legacy: LegacySamplerState): boolean {
  const stored = loadFromStorage<{ soundEnabled?: boolean }>({
    key: TONE_SOURCE_STORAGE_KEY,
    defaultValue: {},
  });
  if (typeof stored.soundEnabled === "boolean") return stored.soundEnabled;
  return typeof legacy.soundEnabled === "boolean" ? legacy.soundEnabled : true;
}
const DEFAULT_VST_STATE: VstPersistedState = {
  selectedPluginPath: null,
  customScanPaths: [],
  scannedAt: null,
};
export const useVstStore = defineStore("vst", () => {
  const legacyState = loadLegacySamplerState();
  const toneSource = ref<ToneSource>(loadToneSource(legacyState));
  const soundEnabled = ref<boolean>(loadSoundEnabled(legacyState));
  cleanupLegacySamplerState();
  watch(
    [toneSource, soundEnabled],
    ([source, enabled]) => {
      saveToStorage(TONE_SOURCE_STORAGE_KEY, {
        toneSource: source,
        soundEnabled: enabled,
      });
    },
    { deep: true },
  );
  const plugins = ref<ScannedPlugin[]>([]);
  const skipped = ref<SkippedPlugin[]>([]);
  const scanError = ref<string | null>(null);
  const scannedAt = ref<number | null>(null);
  const isScanning = ref(false);
  const scanPhase = ref<"idle" | "started" | "done">("idle");
  const scanCount = ref(0);
  const customScanPaths = ref<string[]>([]);
  const effectiveScanPaths = ref<string[]>([]);
  const selectedPluginPath = ref<string | null>(null);
  const loadingPluginPath = ref<string | null>(null);
  const status = ref<VstStatusPayload>({ state: "empty", message: null });
  const pluginInfo = ref<VstPluginInfo | null>(null);
  const loadError = ref<{ path: string; message: string } | null>(null);
  const saved = loadFromStorage<VstPersistedState>({
    key: VST_STORAGE_KEY,
    defaultValue: DEFAULT_VST_STATE,
    mergeWithDefault: true,
  });
  if (saved.selectedPluginPath) {
    selectedPluginPath.value = saved.selectedPluginPath;
  }
  if (Array.isArray(saved.customScanPaths)) {
    customScanPaths.value = [...saved.customScanPaths];
  }
  if (typeof saved.scannedAt === "number") {
    scannedAt.value = saved.scannedAt;
  }
  function persist() {
    saveToStorage<VstPersistedState>(VST_STORAGE_KEY, {
      selectedPluginPath: selectedPluginPath.value,
      customScanPaths: customScanPaths.value,
      scannedAt: scannedAt.value,
    });
  }
  /** 统一设置服务写入 VST 持久化状态（字段级更新后立即落盘） */
  function updatePersistedState(patch: Partial<VstPersistedState>): void {
    if ("selectedPluginPath" in patch) {
      selectedPluginPath.value = patch.selectedPluginPath ?? null;
    }
    if ("customScanPaths" in patch) {
      customScanPaths.value = [...(patch.customScanPaths ?? [])];
    }
    if ("scannedAt" in patch) {
      scannedAt.value = patch.scannedAt ?? null;
    }
    persist();
  }
  function resetPersistedState(): void {
    updatePersistedState({
      selectedPluginPath: null,
      customScanPaths: [],
      scannedAt: null,
    });
  }
  const isRunning = computed(() => status.value.state === "running");
  const canSound = computed(() => {
    if (toneSource.value === "piano") {
      return pianoSamplerState.status.value !== "error";
    }
    return toneSource.value === "vst" && isRunning.value;
  });
  const hasError = computed(() => status.value.state === "error");
  const errorMessage = computed(() => status.value.message);
  const hasScannedAndEmpty = computed(
    () =>
      scannedAt.value !== null &&
      !isScanning.value &&
      scanError.value === null &&
      plugins.value.length === 0,
  );
  const pluginByPath = computed(() => {
    const map = new Map<string, ScannedPlugin>();
    for (const p of plugins.value) map.set(p.path, p);
    return map;
  });
  const skippedByPath = computed(() => {
    const map = new Map<string, SkippedPlugin>();
    for (const s of skipped.value) map.set(s.path, s);
    return map;
  });
  const selectedPlugin = computed<ScannedPlugin | null>(() => {
    if (!selectedPluginPath.value) return null;
    return pluginByPath.value.get(selectedPluginPath.value) ?? null;
  });
  function isPluginUsable(p: ScannedPlugin): boolean {
    return p.hasMidiInput && p.audioOutputs > 0;
  }
  function applyStatus(next: VstStatusPayload) {
    status.value = next;
    if (next.state !== "running") {
      pluginInfo.value = null;
    }
  }
  async function setToneSource(source: ToneSource): Promise<void> {
    if (source === toneSource.value) return;
    toneSource.value = source;
    if (
      source === "vst" &&
      selectedPluginPath.value &&
      !hasScannedAndEmpty.value
    ) {
      await selectPlugin(selectedPluginPath.value, true).catch(() => {});
    }
  }
  async function refreshStatus(): Promise<void> {
    if (!isTauri()) return;
    try {
      const snapshot = await getTauriAPI().vst.getStatus();
      applyStatus(snapshot.status);
      pluginInfo.value = snapshot.plugin;
    } catch (err) {
      logger.warn("[vst] refreshStatus failed: %s", err);
    }
  }
  async function restoreScanPaths(): Promise<void> {
    if (!isTauri()) return;
    try {
      effectiveScanPaths.value = await getTauriAPI().vst.restoreScanPaths(
        customScanPaths.value,
      );
    } catch (err) {
      logger.warn("[vst] restoreScanPaths failed: %s", err);
    }
  }
  async function loadCachedScan(): Promise<boolean> {
    if (!isTauri()) return false;
    try {
      const cache = await getTauriAPI().vst.getScanCache();
      if (!cache) return false;
      applyScanCache(cache);
      return true;
    } catch (err) {
      logger.warn("[vst] loadCachedScan failed: %s", err);
      return false;
    }
  }
  function applyScanCache(cache: {
    paths: string[];
    plugins: ScannedPlugin[];
    skipped: SkippedPlugin[];
    error: string | null;
    scannedAt: number;
  }) {
    plugins.value = cache.plugins;
    skipped.value = cache.skipped;
    scanError.value = cache.error;
    scannedAt.value = cache.scannedAt;
    if (cache.paths.length > 0) {
      effectiveScanPaths.value = cache.paths;
    }
    persist();
  }
  async function scan(): Promise<void> {
    if (!isTauri() || isScanning.value) return;
    isScanning.value = true;
    try {
      const cache = await getTauriAPI().vst.scan();
      applyScanCache(cache);
      logger.info(
        "[vst] scan done: %d plugins, %d skipped, error=%s",
        cache.plugins.length,
        cache.skipped.length,
        cache.error,
      );
    } catch (err) {
      scanError.value = err instanceof Error ? err.message : String(err);
      logger.error("[vst] scan failed: %s", err);
    } finally {
      isScanning.value = false;
    }
  }
  async function addScanPath(path: string): Promise<void> {
    if (!isTauri()) return;
    const normalized = path.trim();
    if (!normalized) return;
    if (customScanPaths.value.includes(normalized)) return;
    try {
      const api = getTauriAPI();
      customScanPaths.value = [...customScanPaths.value, normalized];
      effectiveScanPaths.value = await api.vst.addScanPath(normalized);
      persist();
    } catch (err) {
      customScanPaths.value = customScanPaths.value.filter(
        (p) => p !== normalized,
      );
      logger.warn("[vst] addScanPath failed: %s", err);
      throw err;
    }
  }
  async function removeScanPath(path: string): Promise<void> {
    if (!isTauri()) return;
    try {
      effectiveScanPaths.value = await getTauriAPI().vst.removeScanPath(path);
      customScanPaths.value = customScanPaths.value.filter((p) => p !== path);
      persist();
    } catch (err) {
      logger.warn("[vst] removeScanPath failed: %s", err);
    }
  }
  async function selectPlugin(path: string, openEditor = true): Promise<void> {
    if (!isTauri()) return;
    selectedPluginPath.value = path;
    loadingPluginPath.value = path;
    loadError.value = null;
    persist();
    try {
      await getTauriAPI().vst.load(path, openEditor);
      await refreshStatus();
    } catch (err) {
      loadError.value = {
        path,
        message: err instanceof Error ? err.message : String(err),
      };
      await refreshStatus();
      throw err;
    } finally {
      loadingPluginPath.value = null;
    }
  }
  async function unload(): Promise<void> {
    if (!isTauri()) return;
    try {
      await getTauriAPI().vst.unload();
      await refreshStatus();
    } catch (err) {
      logger.warn("[vst] unload failed: %s", err);
    }
  }
  async function reload(): Promise<void> {
    if (!selectedPluginPath.value) return;
    const path = selectedPluginPath.value;
    await unload();
    await selectPlugin(path, true);
  }
  async function openEditor(): Promise<void> {
    if (!isTauri()) return;
    try {
      await getTauriAPI().vst.openEditor();
      await refreshStatus();
    } catch (err) {
      logger.warn("[vst] openEditor failed: %s", err);
    }
  }
  async function closeEditor(): Promise<void> {
    if (!isTauri()) return;
    try {
      await getTauriAPI().vst.closeEditor();
      await refreshStatus();
    } catch (err) {
      logger.warn("[vst] closeEditor failed: %s", err);
    }
  }
  async function sendMidi(bytes: number[]): Promise<void> {
    if (!isTauri()) return;
    try {
      await getTauriAPI().vst.sendMidi(bytes);
    } catch (err) {
      logger.error("[vst] sendMidi failed: %s", err);
    }
  }
  let unlistenStatus: (() => void) | null = null;
  let unlistenScan: (() => void) | null = null;
  async function subscribeEvents(): Promise<void> {
    if (!isTauri()) return;
    if (unlistenStatus) return;
    const api = getTauriAPI();
    unlistenStatus = await api.vst.onStatus((payload) => {
      applyStatus(payload);
      if (payload.state === "running") {
        void refreshStatus();
      }
    });
    unlistenScan = await api.vst.onScanProgress((progress) => {
      scanPhase.value = progress.phase;
      scanCount.value = progress.count;
    });
  }
  function disposeEvents() {
    unlistenStatus?.();
    unlistenScan?.();
    unlistenStatus = null;
    unlistenScan = null;
  }
  return {
    toneSource,
    soundEnabled,
    canSound,
    plugins,
    skipped,
    scanError,
    scannedAt,
    isScanning,
    scanPhase,
    scanCount,
    customScanPaths,
    effectiveScanPaths,
    selectedPluginPath,
    loadingPluginPath,
    status,
    pluginInfo,
    loadError,
    isRunning,
    hasError,
    errorMessage,
    hasScannedAndEmpty,
    pluginByPath,
    skippedByPath,
    selectedPlugin,
    isPluginUsable,
    updatePersistedState,
    resetPersistedState,
    setToneSource,
    refreshStatus,
    restoreScanPaths,
    loadCachedScan,
    scan,
    addScanPath,
    removeScanPath,
    selectPlugin,
    unload,
    reload,
    openEditor,
    closeEditor,
    sendMidi,
    subscribeEvents,
    disposeEvents,
  };
});
