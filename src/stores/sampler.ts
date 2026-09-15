import { defineStore } from "pinia";
import { ref, computed, watch } from "vue";
import type { LoadProgress } from "smplr";
import { loadFromStorage, saveToStorage } from "@/helpers/storage";
import { InstrumentEvents } from "@/types/instrument-events";
import type { ToneSource } from "@/types/vst";
import { createLogger } from "@/utils/logger";
import instrumentsData from "@/data/instruments.json";
const SAMPLER_STORAGE_KEY = "midi-jar-sampler-state";
const SAMPLER_CACHE_KEY = "midi-jar-sampler-cached-instruments";
const logger = createLogger("sampler");
export type InstrumentFactoryType =
  | "soundfont"
  | "splendid-grand-piano"
  | "electric-piano"
  | "mallet"
  | "mellotron"
  | "drum-machine"
  | "smolken"
  | "versilian"
  | "drum-abuse";
export type InstrumentInfo = {
  id: string;
  name: string;
  category: InstrumentCategory;
  factory: InstrumentFactoryType;
  factoryOptions?: Record<string, unknown>;
  loaded?: boolean;
  loading?: boolean;
  error?: string;
  loadProgress?: number;
};
export type InstrumentCategory =
  | "Piano"
  | "Chromatic Percussion"
  | "Organ"
  | "Guitar"
  | "Bass"
  | "Strings"
  | "Ensemble"
  | "Brass"
  | "Reed"
  | "Pipe"
  | "Synth Lead"
  | "Synth Pad"
  | "Synth Effects"
  | "Ethnic"
  | "Percussive"
  | "Sound Effects"
  | "Drums";
type InstrumentJsonData = {
  version: string;
  instruments: Array<{
    id: string;
    name: string;
    gmProgram: number | null;
    category: InstrumentCategory;
    factory: string;
    factoryOptions?: Record<string, unknown>;
  }>;
  categories: InstrumentCategory[];
};
function parseInstrumentsFromJson(data: InstrumentJsonData): InstrumentInfo[] {
  return data.instruments.map((inst) => ({
    id: inst.id,
    name: inst.name,
    category: inst.category,
    factory: inst.factory as InstrumentFactoryType,
    factoryOptions: inst.factoryOptions,
  }));
}
const DEFAULT_INSTRUMENTS: InstrumentInfo[] = parseInstrumentsFromJson(
  instrumentsData as InstrumentJsonData,
);
export const INSTRUMENT_CATEGORIES: InstrumentCategory[] = [
  "Piano",
  "Chromatic Percussion",
  "Organ",
  "Guitar",
  "Bass",
  "Strings",
  "Ensemble",
  "Brass",
  "Reed",
  "Pipe",
  "Synth Lead",
  "Synth Pad",
  "Synth Effects",
  "Ethnic",
  "Percussive",
  "Sound Effects",
  "Drums",
];
export const instrumentEvents = new InstrumentEvents();
export const useSamplerStore = defineStore("sampler", () => {
  const currentInstrumentId = ref<string | null>(null);
  const instruments = ref<Record<string, InstrumentInfo>>({});
  const isLoading = ref(false);
  const isReady = ref(false);
  const loadProgress = ref<LoadProgress>({ loaded: 0, total: 0 });
  const error = ref<string | null>(null);
  const soundEnabled = ref(true);
  const toneSource = ref<ToneSource>("none");
  const instrumentCatalog = ref<InstrumentInfo[]>(DEFAULT_INSTRUMENTS);
  const isRefreshing = ref(false);
  const isBatchDownloading = ref(false);
  const batchDownloadProgress = ref(0);
  const batchDownloadTotal = ref(0);
  const batchDownloadCompleted = ref(0);
  const savedState = loadFromStorage<{
    currentInstrumentId: string | null;
    soundEnabled: boolean;
    toneSource: ToneSource;
  }>({
    key: SAMPLER_STORAGE_KEY,
    defaultValue: {
      currentInstrumentId: null,
      soundEnabled: true,
      toneSource: "none",
    },
    mergeWithDefault: true,
  });
  if (savedState.currentInstrumentId) {
    currentInstrumentId.value = savedState.currentInstrumentId;
  }
  if (typeof savedState.soundEnabled === "boolean") {
    soundEnabled.value = savedState.soundEnabled;
  }
  if (
    savedState.toneSource === "none" ||
    savedState.toneSource === "sampler" ||
    savedState.toneSource === "vst"
  ) {
    toneSource.value = savedState.toneSource;
  }
  watch(
    [currentInstrumentId, soundEnabled, toneSource],
    ([id, enabled, source]) => {
      saveToStorage(SAMPLER_STORAGE_KEY, {
        currentInstrumentId: id,
        soundEnabled: enabled,
        toneSource: source,
      });
    },
    { deep: true },
  );
  const savedInstrumentId = computed(() => {
    const id = loadFromStorage<{ currentInstrumentId: string | null }>({
      key: SAMPLER_STORAGE_KEY,
      defaultValue: { currentInstrumentId: null },
    }).currentInstrumentId;
    return id;
  });
  const currentInstrument = computed<InstrumentInfo | null>(() => {
    if (!currentInstrumentId.value) return null;
    return instruments.value[currentInstrumentId.value] ?? null;
  });
  const gmInstrumentCatalog = computed<InstrumentInfo[]>(() => {
    return instrumentCatalog.value;
  });
  const gmInstrumentCatalogMap = computed<Map<string, InstrumentInfo>>(() => {
    const map = new Map<string, InstrumentInfo>();
    for (const inst of instrumentCatalog.value) {
      map.set(inst.id, inst);
    }
    return map;
  });
  const instrumentsByCategory = computed<
    Record<InstrumentCategory, InstrumentInfo[]>
  >(() => {
    const result: Record<string, InstrumentInfo[]> = {};
    for (const inst of instrumentCatalog.value) {
      if (!result[inst.category]) result[inst.category] = [];
      result[inst.category].push(inst);
    }
    return result as Record<InstrumentCategory, InstrumentInfo[]>;
  });
  function registerInstrument(info: InstrumentInfo) {
    instruments.value[info.id] = { ...info };
  }
  function persistCachedInstruments() {
    const cachedIds: string[] = [];
    for (const [id, inst] of Object.entries(instruments.value)) {
      if (inst.loaded) {
        cachedIds.push(id);
      }
    }
    saveToStorage(SAMPLER_CACHE_KEY, cachedIds);
  }
  function restoreCachedInstruments() {
    const cachedIds = loadFromStorage<string[]>({
      key: SAMPLER_CACHE_KEY,
      defaultValue: [],
    });
    if (cachedIds.length === 0) return;
    for (const id of cachedIds) {
      const info = instrumentCatalog.value.find((inst) => inst.id === id);
      if (info) {
        instruments.value[id] = {
          ...info,
          loaded: true,
          loading: false,
          loadProgress: 100,
        };
      }
    }
    logger.debug(
      "[sampler] Restored %d cached instruments from localStorage",
      cachedIds.length,
    );
  }
  restoreCachedInstruments();
  if (
    currentInstrumentId.value &&
    instruments.value[currentInstrumentId.value]?.loaded
  ) {
    isReady.value = true;
  }
  async function loadInstrumentsFromJSON(
    jsonPath?: string,
  ): Promise<InstrumentInfo[]> {
    try {
      if (jsonPath) {
        const response = await fetch(jsonPath);
        const data = (await response.json()) as InstrumentJsonData;
        return parseInstrumentsFromJson(data);
      }
      return DEFAULT_INSTRUMENTS;
    } catch (err) {
      console.error("[sampler] Failed to load instruments JSON:", err);
      return DEFAULT_INSTRUMENTS;
    }
  }
  async function refreshInstrumentList(): Promise<void> {
    if (isRefreshing.value) return;
    isRefreshing.value = true;
    try {
      const newList = await loadInstrumentsFromJSON();
      instrumentCatalog.value = newList;
    } finally {
      isRefreshing.value = false;
    }
  }
  let eventsSubscribed = false;
  function subscribeToEvents() {
    if (eventsSubscribed) return;
    eventsSubscribed = true;
    instrumentEvents.onLoadStart.add((args) => {
      registerInstrument(args.instrument);
      isLoading.value = true;
      error.value = null;
      currentInstrumentId.value = args.instrumentId;
      const inst = instruments.value[args.instrumentId];
      if (inst) {
        inst.loading = true;
        inst.loadProgress = 0;
      }
    });
    instrumentEvents.onLoadProgress.add((args) => {
      const inst = instruments.value[args.instrumentId];
      if (inst) {
        inst.loadProgress = args.progress;
      }
      loadProgress.value = {
        loaded: args.progress,
        total: 100,
      };
    });
    instrumentEvents.onLoadSuccess.add((args) => {
      isReady.value = true;
      isLoading.value = false;
      currentInstrumentId.value = args.instrumentId;
      const inst = instruments.value[args.instrumentId];
      if (inst) {
        inst.loaded = true;
        inst.loading = false;
        inst.loadProgress = 100;
      }
      persistCachedInstruments();
    });
    instrumentEvents.onLoadError.add((args) => {
      isLoading.value = false;
      error.value = args.error.message;
      const inst = instruments.value[args.instrumentId];
      if (inst) {
        inst.loading = false;
        inst.error = args.error.message;
        inst.loadProgress = 0;
        inst.loaded = false;
      }
      persistCachedInstruments();
    });
    instrumentEvents.onCacheSwitch.add((args) => {
      currentInstrumentId.value = args.instrumentId;
      isReady.value = true;
      isLoading.value = false;
    });
    instrumentEvents.onBatchStart.add((args) => {
      isBatchDownloading.value = true;
      batchDownloadTotal.value = args.total;
      batchDownloadCompleted.value = 0;
      batchDownloadProgress.value = 0;
    });
    instrumentEvents.onBatchProgress.add((args) => {
      batchDownloadCompleted.value = args.completed;
      batchDownloadProgress.value = args.progress;
    });
    instrumentEvents.onBatchComplete.add(() => {
      isBatchDownloading.value = false;
      batchDownloadProgress.value = 100;
    });
  }
  return {
    currentInstrumentId,
    instruments,
    isLoading,
    isReady,
    loadProgress,
    error,
    soundEnabled,
    toneSource,
    instrumentCatalog,
    isRefreshing,
    isBatchDownloading,
    batchDownloadProgress,
    batchDownloadTotal,
    batchDownloadCompleted,
    currentInstrument,
    gmInstrumentCatalog,
    gmInstrumentCatalogMap,
    instrumentsByCategory,
    savedInstrumentId,
    registerInstrument,
    loadInstrumentsFromJSON,
    refreshInstrumentList,
    subscribeToEvents,
  };
});
