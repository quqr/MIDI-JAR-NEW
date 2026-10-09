import { onUnmounted, ref } from "vue";
import { useVstAudio } from "@/composables/useVstAudio";
import type { AbcNote } from "../types";

/**
 * ABC 播放编排：音符经`useVstAudio` 发声，走项目统一的 VST 音频链路
 * （受 soundEnabled / canSound 门控，支持虚拟 MIDI 输出），不用 abcjs 内置音频。
 *
 * 调度用 `scheduleNoteEvent` 的绝对时间能力，无需新增基础设施。
 */
export function useAbcPlayer() {
  const vstAudio = useVstAudio();
  const isPlaying = ref(false);
  /** 当前高亮的 MIDI 音高；播放结束或停止后回null */
  const currentMidi = ref<number | null>(null);
  const highlightTimers = new Set<ReturnType<typeof setTimeout>>();
  let endTimer: ReturnType<typeof setTimeout> | null = null;

  function clearTimers(): void {
    for (const timer of highlightTimers) clearTimeout(timer);
    highlightTimers.clear();
    if (endTimer != null) {
      clearTimeout(endTimer);
      endTimer = null;
    }
  }

  function stop(): void {
    clearTimers();
    vstAudio.stopAllNotes();
    isPlaying.value = false;
    currentMidi.value = null;
  }

  /**
   * 按绝对秒调度整段播放。
   *
   * 坑：`scheduleNoteEvent` 的 `time` 是相对 AudioContext 当前时刻的绝对秒，
   * 故必须加 `getAudioNow()` 基准；`getAudioNow()` 在 AudioContext 未启动时返回 null，兜底 0。
   */
  function play(notes: readonly AbcNote[]): void {
    stop();
    if (notes.length === 0) return;
    isPlaying.value = true;

    const base = vstAudio.getAudioNow() ?? 0;
    for (const n of notes) {
      vstAudio.scheduleNoteEvent({
        note: n.midi,
        velocity: Math.round(n.velocity * 127),
        time: base + n.startSec,
        duration: n.durationSec,
      });
    }

    // 高亮推进：同一起始秒的多个音（和弦）只取音高最低者，避免闪烁顺序随机
    let lastMidi: number | null = null;
    for (const n of notes) {
      const timer = setTimeout(() => {
        highlightTimers.delete(timer);
        currentMidi.value = n.midi;
        lastMidi = n.midi;
      }, n.startSec * 1000);
      highlightTimers.add(timer);
    }

    const last = notes[notes.length - 1];
    const totalMs = (last.startSec + last.durationSec) * 1000;
    endTimer = setTimeout(() => {
      highlightTimers.clear();
      currentMidi.value = lastMidi;
      isPlaying.value = false;
    }, totalMs);
  }

  // 页面卸载必须停音，否则音符会悬挂（项目硬约定）
  onUnmounted(stop);

  return { isPlaying, currentMidi, play, stop };
}
