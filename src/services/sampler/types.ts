import type { LoadProgress, NoteEvent, StopFn } from "smplr";
import type { InstrumentInfo } from "@/stores/sampler";
export interface SmplrInstance {
  ready: Promise<void>;
  start(event: NoteEvent): StopFn;
  stop(target?: unknown): void;
  output: { volume: number; disconnect: () => void };
  loadProgress: LoadProgress;
  dispose: () => void;
  context: BaseAudioContext;
}
export type CacheState = "idle" | "loading" | "ready" | "error";
export interface CacheEntry {
  instrument: SmplrInstance | null;
  loadingPromise: Promise<LoadResult> | null;
  state: CacheState;
  error?: Error;
  retryCount: number;
}
export interface LoadResult {
  instance: SmplrInstance;
  fromCache: boolean;
}
export interface LoadOptions {
  onProgress?: (percent: number) => void;
}
export type BatchDownloadResult = {
  succeeded: string[];
  failed: Array<{ id: string; error: string }>;
};
export interface CacheManagerDeps {
  createContext: () => Promise<BaseAudioContext>;
  createInstrument: (info: InstrumentInfo) => SmplrInstance;
}
