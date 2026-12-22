import { isObject, mergeDeep } from "@/helpers/object";
import { debounce } from "@/helpers/debounce";
import { assertRegistryVersion } from "@/helpers/persistenceRegistry";
import { createLogger } from "@/utils/logger";

const logger = createLogger("Persist");

/**
 * 受管持久化的统一信封。
 * 迁移前磁盘上存在三种互不兼容的形状（裸对象 / {version,settings} / {version,params}），
 * 统一成 { v, data } 之后，读取路径只需要判断「是不是信封」，其余交给各 store 的
 * readLegacy / migrations 描述。
 */
export interface PersistEnvelope<T> {
  v: number;
  data: T;
}

export type PersistSource = "empty" | "stored" | "migrated" | "reset";

export interface PersistLoadResult<T> {
  value: T;
  /** empty=首次使用；stored=直接命中；migrated=执行过迁移；reset=无法解析/版本过高，回落默认值 */
  source: PersistSource;
}

export interface PersistOptions<T> {
  key: string;
  /** 当前 schema 版本。每次结构调整 +1，并在 migrations 里补一步升级 */
  version: number;
  /** 用工厂而非值，避免多处共享同一份默认对象引用 */
  defaults: () => T;
  /** 旧磁盘格式（无 v/data 信封）的解析器；返回 null 表示「确实无法识别」 */
  readLegacy?: (raw: unknown) => { data: unknown; version: number } | null;
  /** 键为起始版本：migrations[1] 把 v1 升到 v2。缺某一步即视为无法迁移 → 回落默认值 */
  migrations?: Record<number, (data: unknown) => unknown>;
  /** 与默认值合并，默认深度合并（新增字段自动补默认值） */
  merge?: (defaults: T, data: unknown) => T;
  debounceMs?: number;
}

export interface Persisted<T> {
  readonly key: string;
  readonly version: number;
  load(): PersistLoadResult<T>;
  /** 防抖落盘 */
  save(value: T): void;
  /** 立即落盘（退出前 / 测试用） */
  flush(): void;
}

function isEnvelope(raw: unknown): raw is PersistEnvelope<unknown> {
  return isObject(raw) && typeof raw.v === "number" && "data" in raw;
}

type FlushHandler = () => void;

/**
 * 所有 createPersisted 实例的立即落盘入口（按 key 去重，key 唯一）。
 * 统一 flush 事件（visibilitychange: hidden / pagehide / beforeunload / Tauri 退出）
 * 通过 flushAllPersisted() 触发这里，避免各 store 各自挂监听。
 */
const flushHandlers = new Map<string, FlushHandler>();

/** 立即 flush 全部仍带防抖待写的持久化键（同步写 localStorage） */
export function flushAllPersisted(): void {
  for (const [key, flush] of flushHandlers) {
    try {
      flush();
    } catch (e) {
      logger.warn(`flush ${key} 失败: ${String(e)}`);
    }
  }
}

/** 当前登记了 flush 的键（测试与诊断用） */
export function getRegisteredFlushKeys(): string[] {
  return [...flushHandlers.keys()];
}

/** 仅供测试重置登记表，避免跨用例残留 */
export function resetFlushRegistryForTest(): void {
  flushHandlers.clear();
}

export function createPersisted<T>(options: PersistOptions<T>): Persisted<T> {
  const {
    key,
    version,
    defaults,
    readLegacy,
    migrations,
    debounceMs = 300,
  } = options;

  assertRegistryVersion(key, version);

  const merge: (defaultsValue: T, data: unknown) => T =
    options.merge ??
    ((defaultsValue: T, data: unknown) => {
      if (data === undefined || data === null) return defaultsValue;
      if (!isObject(defaultsValue) || !isObject(data)) return data as T;
      return mergeDeep(defaultsValue, data) as T;
    });

  let pending: T | null = null;

  const write = (value: T): void => {
    pending = null;
    try {
      localStorage.setItem(key, JSON.stringify({ v: version, data: value }));
    } catch (e) {
      logger.warn(`写入 ${key} 失败（隐私模式/配额不足）: ${String(e)}`);
    }
  };

  const debouncedWrite = debounce(() => {
    if (pending !== null) write(pending);
  }, debounceMs);

  function load(): PersistLoadResult<T> {
    const fallback = (): T => merge(defaults(), undefined);
    let raw: unknown;
    try {
      const text = localStorage.getItem(key);
      if (!text) return { value: fallback(), source: "empty" };
      raw = JSON.parse(text);
    } catch (e) {
      logger.warn(`解析 ${key} 失败，回落默认值: ${String(e)}`);
      return { value: fallback(), source: "reset" };
    }

    let from = 1;
    let data: unknown = raw;
    if (isEnvelope(raw)) {
      from = raw.v;
      data = raw.data;
    } else if (readLegacy) {
      const legacy = readLegacy(raw);
      if (!legacy) {
        logger.warn(`${key} 旧格式无法识别，回落默认值`);
        return { value: fallback(), source: "reset" };
      }
      from = legacy.version;
      data = legacy.data;
    }

    if (from > version) {
      logger.warn(
        `${key} 存储版本 v${from} 高于当前 v${version}（可能降级运行），回落默认值`,
      );
      return { value: fallback(), source: "reset" };
    }

    let migrated = false;
    for (let v = from; v < version; v++) {
      const step = migrations?.[v];
      if (!step) {
        logger.warn(`${key} 缺少 v${v}→v${v + 1} 迁移，回落默认值`);
        return { value: fallback(), source: "reset" };
      }
      data = step(data);
      migrated = true;
    }

    const value = merge(defaults(), data);
    if (migrated) {
      // 迁移后立刻回写，避免每次启动重复迁移；也避免旧信封与半迁移状态长期共存
      write(value);
    }
    return { value, source: migrated ? "migrated" : "stored" };
  }

  function save(value: T): void {
    pending = value;
    debouncedWrite();
  }

  function flush(): void {
    debouncedWrite.cancel();
    if (pending !== null) write(pending);
  }

  flushHandlers.set(key, flush);

  return { key, version, load, save, flush };
}
