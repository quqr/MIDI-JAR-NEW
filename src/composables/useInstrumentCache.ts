import { ref } from "vue";
import { createLogger } from "@/utils/logger";
const logger = createLogger("InstrumentCache");
export function useInstrumentCache() {
  const isClearing = ref(false);
  async function getInstrumentCacheSize(instrumentId: string): Promise<number> {
    try {
      const cacheNames = await caches.keys();
      let totalSize = 0;
      for (const name of cacheNames) {
        if (name.includes("midi-jar-sampler")) {
          const cache = await caches.open(name);
          const requests = await cache.keys();
          for (const req of requests) {
            const url = req.url;
            if (
              url.includes(instrumentId) ||
              url.includes(encodeURIComponent(instrumentId))
            ) {
              const response = await cache.match(req);
              if (response) {
                const blob = await response.blob();
                totalSize += blob.size;
              }
            }
          }
        }
      }
      return totalSize;
    } catch (err) {
      logger.warn("getInstrumentCacheSize error: %s", err);
      return 0;
    }
  }
  async function clearInstrumentCache(instrumentId: string): Promise<boolean> {
    isClearing.value = true;
    try {
      const cacheNames = await caches.keys();
      let cleared = false;
      for (const name of cacheNames) {
        if (name.includes("midi-jar-sampler")) {
          const cache = await caches.open(name);
          const requests = await cache.keys();
          for (const req of requests) {
            const url = req.url;
            if (
              url.includes(instrumentId) ||
              url.includes(encodeURIComponent(instrumentId))
            ) {
              await cache.delete(req);
              cleared = true;
            }
          }
        }
      }
      if (cleared) {
        logger.info("Cleared cache for instrument: %s", instrumentId);
      }
      return cleared;
    } catch (err) {
      logger.error("clearInstrumentCache error: %s", err);
      return false;
    } finally {
      isClearing.value = false;
    }
  }
  function getLocalStorageSize(): number {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        const value = localStorage.getItem(key);
        if (value) {
          total += key.length + value.length;
        }
      }
    }
    return total * 2;
  }
  async function getCacheStorageSize(): Promise<number> {
    try {
      const cacheNames = await caches.keys();
      let totalSize = 0;
      for (const name of cacheNames) {
        const cache = await caches.open(name);
        const requests = await cache.keys();
        for (const req of requests) {
          const response = await cache.match(req);
          if (response) {
            const blob = await response.blob();
            totalSize += blob.size;
          }
        }
      }
      return totalSize;
    } catch (err) {
      logger.warn("getCacheStorageSize error: %s", err);
      return 0;
    }
  }
  async function clearAllCaches(): Promise<{
    localStorage: boolean;
    cacheStorage: boolean;
  }> {
    const result = { localStorage: false, cacheStorage: false };
    try {
      const keysToPreserve = ["midi-jar-settings", "midi-jar-theme"];
      const preserved: Record<string, string> = {};
      for (const key of keysToPreserve) {
        const value = localStorage.getItem(key);
        if (value) {
          preserved[key] = value;
        }
      }
      localStorage.clear();
      for (const [key, value] of Object.entries(preserved)) {
        localStorage.setItem(key, value);
      }
      result.localStorage = true;
    } catch (err) {
      logger.error("Failed to clear localStorage: %s", err);
    }
    try {
      const cacheNames = await caches.keys();
      for (const name of cacheNames) {
        if (name.includes("midi-jar")) {
          await caches.delete(name);
        }
      }
      result.cacheStorage = true;
    } catch (err) {
      logger.error("Failed to clear CacheStorage: %s", err);
    }
    logger.info(
      "Clear all caches: localStorage=%s, cacheStorage=%s",
      result.localStorage,
      result.cacheStorage,
    );
    return result;
  }
  return {
    isClearing,
    getInstrumentCacheSize,
    clearInstrumentCache,
    getLocalStorageSize,
    getCacheStorageSize,
    clearAllCaches,
  };
}
