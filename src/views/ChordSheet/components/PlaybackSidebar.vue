<template>
  <!-- 播放/混音竖栏：布局照抄原项目右侧面板，播放引擎未接入处全部置灰 -->
  <aside
    class="flex w-64 shrink-0 flex-col gap-3 overflow-y-auto bg-base-100 p-3"
  >
    <!-- 走带按钮 + 时间 -->
    <div class="flex items-center justify-center gap-1">
      <button
        class="flex h-9 w-16 items-center justify-center rounded-full text-primary-content opacity-50"
        :class="song ? 'bg-primary' : 'bg-base-content/20'"
        disabled
        :aria-label="t('chordSheet.stop')"
      >
        <Icon name="stop" :size="16" />
      </button>
      <button
        class="flex h-9 w-16 items-center justify-center rounded-full text-primary-content opacity-50"
        :class="song ? 'bg-primary' : 'bg-base-content/20'"
        disabled
        :aria-label="t('chordSheet.play')"
      >
        <Icon name="play" :size="16" />
      </button>
    </div>
    <div
      class="flex items-center justify-between font-mono text-[11px] tabular-nums opacity-60"
    >
      <span>0:00</span>
      <span>-0:00</span>
    </div>
    <div class="h-0.5 w-full overflow-hidden rounded bg-base-content/15">
      <div class="h-full w-0 bg-primary"></div>
    </div>

    <!-- 速度 / 重复 / 调 -->
    <div class="flex items-start justify-around">
      <div class="flex flex-col items-center gap-0.5">
        <div class="flex items-center gap-1">
          <button
            class="flex h-4 w-4 items-center justify-center rounded-sm text-base-content/60 hover:bg-base-content/10"
            :disabled="!song"
            @click="stepBpm(1)"
          >
            ▲
          </button>
          <span
            class="text-[18px] font-medium leading-tight text-primary tabular-nums"
            >{{ song?.bpm ?? "—" }}</span
          >
          <button
            class="flex h-4 w-4 items-center justify-center rounded-sm text-base-content/60 hover:bg-base-content/10"
            :disabled="!song"
            @click="stepBpm(-1)"
          >
            ▼
          </button>
        </div>
        <span class="text-[10px] uppercase tracking-wide opacity-60">{{
          t("chordSheet.tempo")
        }}</span>
      </div>
      <div class="flex flex-col items-center gap-0.5">
        <div class="flex items-center gap-1">
          <button
            class="flex h-4 w-4 items-center justify-center rounded-sm text-base-content/60 hover:bg-base-content/10"
            :disabled="!song"
            @click="stepRepeats(1)"
          >
            ▲
          </button>
          <span
            class="text-[18px] font-medium leading-tight text-primary tabular-nums"
            >{{ song?.repeats ?? "—" }}</span
          >
          <button
            class="flex h-4 w-4 items-center justify-center rounded-sm text-base-content/60 hover:bg-base-content/10"
            :disabled="!song"
            @click="stepRepeats(-1)"
          >
            ▼
          </button>
        </div>
        <span class="text-[10px] uppercase tracking-wide opacity-60">{{
          t("chordSheet.repeats")
        }}</span>
      </div>
      <div class="flex flex-col items-center gap-0.5">
        <span class="text-[18px] font-medium leading-tight text-primary">{{
          song?.key || "—"
        }}</span>
        <span class="text-[10px] uppercase tracking-wide opacity-60">{{
          t("chordSheet.key")
        }}</span>
      </div>
    </div>

    <!-- 风格 -->
    <div class="text-center">
      <p class="text-[15px] font-medium text-primary">
        {{ song?.style || t("chordSheet.noStyle") }}
      </p>
      <p class="text-[10px] opacity-60">{{ t("chordSheet.style") }}</p>
    </div>

    <!-- 小节长度 -->
    <div>
      <p class="mb-1 text-center text-[11px] opacity-60">
        {{ t("chordSheet.barLength") }}
      </p>
      <div class="join mx-auto flex w-fit" role="group">
        <button class="btn btn-xs join-item opacity-50" disabled>
          {{ t("chordSheet.barHalf") }}
        </button>
        <button class="btn btn-xs join-item btn-primary opacity-50" disabled>
          {{ t("chordSheet.barNormal") }}
        </button>
        <button class="btn btn-xs join-item opacity-50" disabled>
          {{ t("chordSheet.barDouble") }}
        </button>
      </div>
    </div>

    <!-- 音量滑条 -->
    <div class="flex flex-col gap-2">
      <label class="flex items-center gap-2">
        <Icon name="speaker" :size="14" class="shrink-0 opacity-60" />
        <span class="w-16 shrink-0 text-[11px] opacity-60">{{
          t("chordSheet.mainVol")
        }}</span>
        <input
          type="range"
          class="range range-primary range-xs"
          value="80"
          disabled
        />
      </label>
      <label class="flex items-center gap-2">
        <Icon name="piano" :size="14" class="shrink-0 opacity-60" />
        <span class="w-16 shrink-0 text-[11px] opacity-60">Piano</span>
        <input
          type="range"
          class="range range-primary range-xs"
          value="80"
          disabled
        />
      </label>
      <label class="flex items-center gap-2">
        <Icon name="speaker" :size="14" class="shrink-0 opacity-60" />
        <span class="w-16 shrink-0 text-[11px] opacity-60">{{
          t("chordSheet.acousticBass")
        }}</span>
        <input
          type="range"
          class="range range-primary range-xs"
          value="80"
          disabled
        />
      </label>
      <label class="flex items-center gap-2">
        <Icon name="speaker" :size="14" class="shrink-0 opacity-60" />
        <span class="w-16 shrink-0 text-[11px] opacity-60">{{
          t("chordSheet.realDrums")
        }}</span>
        <input
          type="range"
          class="range range-primary range-xs"
          value="80"
          disabled
        />
      </label>
      <label class="flex items-center gap-2">
        <Icon name="water" :size="14" class="shrink-0 opacity-60" />
        <span class="w-16 shrink-0 text-[11px] opacity-60">{{
          t("chordSheet.reverb")
        }}</span>
        <input
          type="range"
          class="range range-primary range-xs"
          value="30"
          disabled
        />
      </label>
    </div>

    <button class="btn btn-ghost btn-xs mx-auto text-primary" disabled>
      {{ t("chordSheet.resetInstruments") }}
    </button>
    <label class="flex items-center justify-end gap-2 text-[11px] opacity-50">
      {{ t("chordSheet.extendedHarmony") }}
      <input type="checkbox" class="toggle toggle-primary toggle-sm" disabled />
    </label>

    <!-- 练习 -->
    <div
      class="flex flex-col gap-1 border-t border-base-content/10 pt-2 text-[12px]"
    >
      <div class="flex items-center justify-between opacity-50">
        <span>{{ t("chordSheet.practiceTempo") }}</span>
        <span>{{ t("chordSheet.off") }}</span>
      </div>
      <div class="flex items-center justify-between opacity-50">
        <span>{{ t("chordSheet.practiceTranspose") }}</span>
        <span>{{ t("chordSheet.off") }}</span>
      </div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import type { ChordSheetSong } from "../domain/types";
import { useChordSheetStore } from "../stores/chordSheet";

const props = defineProps<{ song: ChordSheetSong | null }>();
const { t } = useI18n();
const store = useChordSheetStore();

const BPM_MIN = 40;
const BPM_MAX = 360;

function clampBpm(value: number): number {
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}

function stepBpm(delta: number): void {
  if (!props.song) return;
  store.updateSong(props.song.id, { bpm: clampBpm(props.song.bpm + delta) });
}

function stepRepeats(delta: number): void {
  if (!props.song) return;
  store.updateSong(props.song.id, {
    repeats: Math.min(10, Math.max(1, (props.song.repeats ?? 1) + delta)),
  });
}
</script>
