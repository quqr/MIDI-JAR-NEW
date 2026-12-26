import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { createPersisted } from "@/helpers/persist";

export type MidiInputChannel = "all" | number;

export interface MidiInputFilter {
  /** "all" 或设备名（Web MIDI 端口名 / 系统设备名） */
  device: string;
  /** "all" 或 1..16 的 MIDI 通道 */
  channel: MidiInputChannel;
}

export const MIDI_INPUT_FILTER_STORAGE_KEY = "midi-jar-midi-input";

export const DEFAULT_MIDI_INPUT_FILTER: MidiInputFilter = {
  device: "all",
  channel: "all",
};

function normalizeChannel(value: unknown): MidiInputChannel {
  if (typeof value === "number" && Number.isInteger(value)) {
    return value >= 1 && value <= 16 ? value : "all";
  }
  if (typeof value === "string" && value !== "all") {
    const parsed = Number(value);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 16) return parsed;
  }
  return "all";
}

function normalizeFilter(value: unknown): MidiInputFilter {
  if (!value || typeof value !== "object")
    return { ...DEFAULT_MIDI_INPUT_FILTER };
  const raw = value as Partial<MidiInputFilter>;
  return {
    device:
      typeof raw.device === "string" && raw.device.trim() ? raw.device : "all",
    channel: normalizeChannel(raw.channel),
  };
}

const persistedFilter = createPersisted<MidiInputFilter>({
  key: MIDI_INPUT_FILTER_STORAGE_KEY,
  version: 1,
  defaults: () => ({ ...DEFAULT_MIDI_INPUT_FILTER }),
  merge: (_defaults, data) => normalizeFilter(data),
});

/**
 * 全局 MIDI 输入过滤器（设备名 + 通道）。
 * 在 useMidiMessagesStore 分发前生效，所有 namespace 共享同一筛选结果。
 */
export const useMidiInputFilterStore = defineStore("midiInputFilter", () => {
  const filter = ref<MidiInputFilter>(persistedFilter.load().value);
  watch(
    filter,
    (value) => {
      persistedFilter.save(value);
    },
    { deep: true },
  );

  function setDevice(device: string): void {
    filter.value = { ...filter.value, device: device.trim() || "all" };
  }
  function setChannel(channel: MidiInputChannel): void {
    filter.value = {
      ...filter.value,
      channel: channel === "all" ? "all" : normalizeChannel(channel),
    };
  }
  function reset(): void {
    filter.value = { ...DEFAULT_MIDI_INPUT_FILTER };
  }

  return { filter, setDevice, setChannel, reset };
});

/** 消息是否通过当前过滤器（系统消息没有通道概念，不受通道过滤影响） */
export function matchesMidiInputFilter(
  filter: MidiInputFilter,
  message: readonly number[],
  device: string,
): boolean {
  if (filter.device !== "all" && device !== filter.device) return false;
  if (filter.channel === "all") return true;
  const status = message[0];
  if (typeof status !== "number") return true;
  if (status >= 0xf0) return true;
  const channel = (status & 0x0f) + 1;
  return channel === filter.channel;
}
