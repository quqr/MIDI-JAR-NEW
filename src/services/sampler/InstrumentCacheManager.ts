import type { InstrumentInfo } from "@/stores/sampler";
import type {
  CacheEntry,
  CacheManagerDeps,
  LoadOptions,
  LoadResult,
  SmplrInstance,
} from "./types";
import { createLogger } from "@/utils/logger";
const logger = createLogger("InstrumentCacheManager");
const MAX_RETRY_COUNT = 3;
const PROGRESS_POLL_MS = 100;
export class InstrumentCacheManager {
  private readonly pool = new Map<string, CacheEntry>();
  private readonly deps: CacheManagerDeps;
  private active: SmplrInstance | null = null;
  private lastSuccessfulId: string | null = null;
  constructor(deps: CacheManagerDeps) {
    this.deps = deps;
  }
  isReady(id: string): boolean {
    const e = this.pool.get(id);
    return e?.state === "ready" && e.instrument != null;
  }
  getEntry(id: string): CacheEntry | undefined {
    return this.pool.get(id);
  }
  getPool(): ReadonlyMap<string, CacheEntry> {
    return this.pool;
  }
  getActive(): SmplrInstance | null {
    return this.active;
  }
  getLastSuccessfulId(): string | null {
    return this.lastSuccessfulId;
  }
  getLoadingPromise(id: string): Promise<LoadResult> | null {
    return this.pool.get(id)?.loadingPromise ?? null;
  }
  load(
    id: string,
    info: InstrumentInfo,
    opts: LoadOptions = {},
  ): Promise<LoadResult> {
    const existing = this.pool.get(id);
    if (existing?.state === "ready" && existing.instrument) {
      this.setActive(existing.instrument, id);
      logger.debug("[CacheManager] Cache hit: %s", id);
      return Promise.resolve({
        instance: existing.instrument,
        fromCache: true,
      });
    }
    if (existing?.state === "loading" && existing.loadingPromise) {
      logger.debug("[CacheManager] Reusing loading promise: %s", id);
      return existing.loadingPromise;
    }
    if (existing?.state === "error" && existing.retryCount >= MAX_RETRY_COUNT) {
      logger.warn("[CacheManager] Max retries reached: %s", id);
      return Promise.reject(
        existing.error ?? new Error(`Failed to load instrument: ${id}`),
      );
    }
    let entry = existing;
    if (!entry) {
      entry = {
        instrument: null,
        loadingPromise: null,
        state: "idle",
        retryCount: 0,
      };
      this.pool.set(id, entry);
    }
    entry.state = "loading";
    const promise = this.doLoad(id, info, opts, entry);
    entry.loadingPromise = promise;
    return promise;
  }
  private async doLoad(
    id: string,
    info: InstrumentInfo,
    opts: LoadOptions,
    entry: CacheEntry,
  ): Promise<LoadResult> {
    await this.deps.createContext();
    this.maybeDisposeActiveExcept(id);
    try {
      const instance = this.deps.createInstrument(info);
      const stopPoll = this.startProgressPoll(instance, opts.onProgress);
      try {
        await instance.ready;
      } finally {
        stopPoll();
      }
      entry.instrument = instance;
      entry.state = "ready";
      entry.loadingPromise = null;
      this.setActive(instance, id);
      const fromCache = this.computeFromCache(instance);
      logger.info("[CacheManager] Loaded: %s", info.name);
      return { instance, fromCache };
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      entry.state = "error";
      entry.error = error;
      entry.retryCount += 1;
      entry.loadingPromise = null;
      this.restoreActiveToLastSuccessful();
      logger.error("[CacheManager] Failed to load %s: %s", id, error.message);
      throw err;
    }
  }
  async downloadToCache(
    id: string,
    info: InstrumentInfo,
    onProgress?: (percent: number) => void,
  ): Promise<void> {
    await this.deps.createContext();
    const instance = this.deps.createInstrument(info);
    const stopPoll = this.startProgressPoll(instance, onProgress);
    try {
      await instance.ready;
    } finally {
      stopPoll();
    }
    try {
      instance.dispose();
    } catch (err) {
      logger.warn("[CacheManager] dispose after download error: %s", err);
    }
    logger.info("[CacheManager] Cached (download): %s", id);
  }
  unload(id: string): boolean {
    if (this.lastSuccessfulId === id) {
      logger.warn(
        "[CacheManager] Cannot unload current active instrument: %s",
        id,
      );
      return false;
    }
    const entry = this.pool.get(id);
    if (!entry) {
      logger.debug("[CacheManager] Instrument not in cache pool: %s", id);
      return false;
    }
    if (entry.state === "loading") {
      logger.warn(
        "[CacheManager] Cannot unload instrument while loading: %s",
        id,
      );
      return false;
    }
    if (entry.instrument) {
      try {
        entry.instrument.dispose();
      } catch (err) {
        logger.warn("[CacheManager] dispose error for %s: %s", id, err);
      }
    }
    this.pool.delete(id);
    logger.info("[CacheManager] Unloaded: %s", id);
    return true;
  }
  disposeAll(): void {
    if (this.active) {
      try {
        this.active.dispose();
      } catch (err) {
        logger.warn("[CacheManager] dispose active error: %s", err);
      }
      this.active = null;
    }
    for (const [id, entry] of this.pool) {
      if (entry.instrument) {
        try {
          entry.instrument.dispose();
        } catch (err) {
          logger.warn("[CacheManager] dispose cache error for %s: %s", id, err);
        }
      }
    }
    this.pool.clear();
    this.lastSuccessfulId = null;
    logger.info("[CacheManager] Disposed all");
  }
  resetLastSuccessful(): void {
    this.lastSuccessfulId = null;
  }
  private setActive(instance: SmplrInstance, id: string): void {
    if (this.active && this.active !== instance) {
      try {
        this.active.dispose();
      } catch (err) {
        logger.warn("[CacheManager] dispose old active error: %s", err);
      }
    }
    this.active = instance;
    this.lastSuccessfulId = id;
  }
  private maybeDisposeActiveExcept(keepId: string): void {
    if (!this.active) return;
    const oldId = this.lastSuccessfulId;
    const oldEntry = oldId ? this.pool.get(oldId) : undefined;
    if (oldEntry?.state === "ready") {
      logger.debug("[CacheManager] Keeping old instrument in cache: %s", oldId);
    } else {
      try {
        this.active.dispose();
        logger.debug(
          "[CacheManager] Disposed old instrument (not in cache): %s",
          oldId,
        );
      } catch (err) {
        logger.warn("[CacheManager] dispose old error: %s", err);
      }
    }
    this.active = null;
    void keepId;
  }
  private restoreActiveToLastSuccessful(): void {
    const lastId = this.lastSuccessfulId;
    if (lastId) {
      const entry = this.pool.get(lastId);
      if (entry?.state === "ready" && entry.instrument) {
        this.active = entry.instrument;
        logger.debug(
          "[CacheManager] Restored active to last successful: %s",
          lastId,
        );
      }
    }
  }
  private startProgressPoll(
    instance: SmplrInstance,
    onProgress?: (percent: number) => void,
  ): () => void {
    if (!onProgress) return () => {};
    const handle = setInterval(() => {
      try {
        const p = instance.loadProgress;
        if (p && p.total > 0) {
          onProgress(Math.round((p.loaded / p.total) * 100));
        }
      } catch {
      }
    }, PROGRESS_POLL_MS);
    return () => clearInterval(handle);
  }
  private computeFromCache(instance: SmplrInstance): boolean {
    const p = instance.loadProgress;
    return !!(p && p.loaded === p.total);
  }
}
