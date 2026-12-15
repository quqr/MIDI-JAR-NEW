import { defineStore } from "pinia";
import { computed, shallowRef } from "vue";
import { createPersisted } from "@/helpers/persist";
import { createLogger } from "@/utils/logger";
import {
  applyCommand,
  createEmptySession,
  migrateSessionData,
  validateSession,
  type SatbSession,
  type SessionCommand,
} from "@/domain/satb";

const logger = createLogger("SatbSession");
const STORAGE_KEY = "midi-jar-satb-session";
const SESSION_VERSION = 1;
const HISTORY_LIMIT = 50;

/** 会话无法迁移时回落默认值；结构非法同样回落，避免把坏数据写回磁盘。 */
const persistedSession = createPersisted<SatbSession>({
  key: STORAGE_KEY,
  version: SESSION_VERSION,
  defaults: () => createEmptySession(),
  merge: (_defaults, data) => {
    // 旧会话缺字段（如 cadenceAnnotations）先补齐再校验，避免直接判非法后重置。
    const migrated = migrateSessionData(data);
    if (!migrated) return createEmptySession();
    return validateSession(migrated).length === 0
      ? migrated
      : createEmptySession();
  },
});

export type SatbSessionError = {
  code: string;
  messageKey: string;
};

export const useSatbSessionStore = defineStore("satbSession", () => {
  const loaded = persistedSession.load();
  if (loaded.source === "reset")
    logger.warn("SATB 会话无法迁移，已回落默认会话");

  // 会话是不可变帧：只在整帧替换时通知视图。用 shallowRef 避免深层 Proxy
  // 进入领域层（structuredClone 无法克隆 Proxy）。
  const session = shallowRef<SatbSession>(loaded.value);
  if (loaded.source === "empty") {
    // 首次使用先落一份默认会话，避免用户尚未编辑就丢掉「已有会话」这个事实。
    persistedSession.save(loaded.value);
    persistedSession.flush();
  }
  const past = shallowRef<SatbSession[]>([]);
  const future = shallowRef<SatbSession[]>([]);
  const lastError = shallowRef<SatbSessionError | null>(null);

  const canUndo = computed(() => past.value.length > 0);
  const canRedo = computed(() => future.value.length > 0);

  function persist(next: SatbSession) {
    session.value = next;
    persistedSession.save(next);
  }

  function commit(next: SatbSession) {
    past.value = [...past.value.slice(-(HISTORY_LIMIT - 1)), session.value];
    future.value = [];
    lastError.value = null;
    persist(next);
  }

  function dispatch(command: SessionCommand): boolean {
    const result = applyCommand(session.value, command);
    if (!result.ok) {
      lastError.value = result.error;
      return false;
    }
    commit(result.session);
    return true;
  }

  function undo(): boolean {
    const previous = past.value[past.value.length - 1];
    if (!previous) return false;
    future.value = [session.value, ...future.value];
    past.value = past.value.slice(0, -1);
    persist(previous);
    return true;
  }

  function redo(): boolean {
    const next = future.value[0];
    if (!next) return false;
    past.value = [...past.value, session.value];
    future.value = future.value.slice(1);
    persist(next);
    return true;
  }

  function replaceSession(next: SatbSession): void {
    if (validateSession(next).length > 0) {
      lastError.value = {
        code: "invalid-params",
        messageKey: "satb.validate.session",
      };
      return;
    }
    past.value = [];
    future.value = [];
    lastError.value = null;
    persist(next);
  }

  function resetSession(): void {
    past.value = [];
    future.value = [];
    lastError.value = null;
    persist(createEmptySession());
  }

  function clearError(): void {
    lastError.value = null;
  }

  function flush(): void {
    persistedSession.flush();
  }

  if (typeof window !== "undefined") {
    window.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    window.addEventListener("beforeunload", () => flush());
  }

  return {
    session,
    canUndo,
    canRedo,
    lastError,
    dispatch,
    undo,
    redo,
    replaceSession,
    resetSession,
    clearError,
    flush,
  };
});
