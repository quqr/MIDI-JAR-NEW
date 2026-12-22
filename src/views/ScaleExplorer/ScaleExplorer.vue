<script setup lang="ts">
import { computed, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { Note, Scale, ScaleType } from "tonal";
import { PianoKeyboard } from "@/components/PianoKeyboard";
import { Notation } from "@/components/Notation";
import { getKeySignature } from "@/helpers/note";
import { useScalePlayer } from "@/composables/useScalePlayer";
import { useVstAudio } from "@/composables/useVstAudio";
import type { KeyboardSettings } from "@/types/settings";
import {
  SCALE_GROUPS,
  allScaleEntries,
  scaleTypeName,
  type ScaleEntry,
} from "./scaleData";

const { t, locale } = useI18n();

// 根音用 ASCII 拼写（tonal 只认 "C#"，不认 Unicode "C♯"），显示层再替换
const ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

// 音程中文名：键为 tonal interval 原样格式（数字在前、质量在后）
const INTERVAL_NAMES: Record<string, string> = {
  "1P": "scaleExplorer.intervalName.1P",
  "2m": "scaleExplorer.intervalName.2m",
  "2M": "scaleExplorer.intervalName.2M",
  "2A": "scaleExplorer.intervalName.2A",
  "3m": "scaleExplorer.intervalName.3m",
  "3M": "scaleExplorer.intervalName.3M",
  "3d": "scaleExplorer.intervalName.3d",
  "4P": "scaleExplorer.intervalName.4P",
  "4A": "scaleExplorer.intervalName.4A",
  "5d": "scaleExplorer.intervalName.5d",
  "5P": "scaleExplorer.intervalName.5P",
  "5A": "scaleExplorer.intervalName.5A",
  "6m": "scaleExplorer.intervalName.6m",
  "6M": "scaleExplorer.intervalName.6M",
  "6d": "scaleExplorer.intervalName.6d",
  "7m": "scaleExplorer.intervalName.7m",
  "7M": "scaleExplorer.intervalName.7M",
  "7A": "scaleExplorer.intervalName.7A",
  "8P": "scaleExplorer.intervalName.8P",
};

const root = ref("C");
const scaleId = ref("naturalMajor");
// 键盘起始八度：C3–C5 可选
const octave = ref(4);
const playing = ref(false);
const currentMidi = ref<number | null>(null);
const { playScale, stopScale } = useScalePlayer();
const vstAudio = useVstAudio();

// 中文名/英文名显示（音阶名为领域数据，存于 scaleData 表，随 locale 切换）
function isZhLocale(): boolean {
  return locale.value.toLowerCase().startsWith("zh");
}
function scaleLabel(entry: ScaleEntry): string {
  return isZhLocale() ? entry.zh : entry.en;
}
function groupLabel(group: { zh: string; en: string }): string {
  return isZhLocale() ? group.zh : group.en;
}

// 当前音阶条目（从数据表查找，兜底自然大调）
const currentDef = computed<ScaleEntry>(
  () =>
    allScaleEntries().find((s) => s.id === scaleId.value) ??
    allScaleEntries()[0],
);

// 数据派生：前置空值防御，tonal 对无效输入返回空对象而不抛异常
const scaleInfo = computed(() => {
  const def = currentDef.value;
  const type = scaleTypeName(def);
  const scale = Scale.get(`${root.value} ${type}`);
  const scaleType = ScaleType.get(type);
  return {
    def,
    empty: scale.empty || scaleType.intervals.length === 0,
    // 无八度音名形态（["C","D",...]）
    pcNotes: scale.notes as string[],
    intervals: scaleType.intervals as string[],
  };
});

// 带八度 midi 形态（键盘/五线谱高亮用）；Note.midi("Db") 是 undefined，必须拼八度
const midiNotes = computed<number[]>(() => {
  if (scaleInfo.value.empty) return [];
  return scaleInfo.value.pcNotes
    .map((n) => Note.midi(`${n}${octave.value}`))
    .filter((m): m is number => m !== undefined);
});

// 半音公式：相邻 midi 差
const semitoneFormula = computed<number[]>(() => {
  const midi = midiNotes.value;
  return midi.slice(1).map((m, i) => m - midi[i]);
});

// 播放序列：与键盘同起始八度，含上方八度回根音
function scaleSequence(): string[] {
  const { pcNotes, empty } = scaleInfo.value;
  if (empty) return [];
  const asc = pcNotes.map((n) => `${n}${octave.value}`);
  asc.push(`${pcNotes[0]}${octave.value + 1}`);
  return asc;
}

async function play(direction: "up" | "down" | "both"): Promise<void> {
  playing.value = true;
  await playScale({
    notes: scaleSequence(),
    direction,
    duration: 400,
    onNote: (info) => {
      currentMidi.value = Note.midi(info.note) ?? null;
    },
  });
  playing.value = false;
  currentMidi.value = null;
}

function stop(): void {
  stopScale();
  playing.value = false;
  currentMidi.value = null;
}

function playOneNote(midi: number): void {
  // 单音试听
  vstAudio.playNote(midi, 80, 0.5);
}

function displayRoot(rootName: string): string {
  return rootName.replace("#", "♯");
}

function intervalLabel(interval: string): string {
  const key = INTERVAL_NAMES[interval];
  return key ? t(key) : interval;
}

// 五线谱：调号随根音走（getKeySignature 兼容 "C#" 等升号拼写）
const keySignature = computed(() => getKeySignature(root.value));

// 五线谱音符：直传 tonal 固定拼写（字母定谱线，切调号不偏移）
const notationNotes = computed(() =>
  scaleInfo.value.pcNotes.map((n) => `${n}${octave.value}`),
);

// 键盘配置：跟随起始八度显示两个八度；label=note 开启按键标签，keyName=pitchClass 显示音名字母
const keyboardSettings = computed<KeyboardSettings>(() => ({
  skin: "coral",
  from: `C${octave.value}`,
  to: `B${octave.value + 1}`,
  label: "note",
  keyName: "pitchClass",
  sizes: { radius: 2 },
  colors: { white: null, black: null, played: null },
}));

onUnmounted(stop);
</script>

<template>
  <!-- 外层固定高度壳（AppLayout 固定高），三区：侧栏+详情 -->
  <div class="h-full flex flex-col min-h-0">
    <!-- 手机/平板窄屏选择器（md 以下显示，桌面用侧栏） -->
    <div
      class="md:hidden shrink-0 flex gap-2 p-3 border-b border-base-300 bg-base-200"
    >
      <select v-model="root" class="select select-sm select-bordered flex-1">
        <option v-for="r in ROOTS" :key="r" :value="r">
          {{ t("scaleExplorer.root") }}: {{ displayRoot(r) }}
        </option>
      </select>
      <select v-model="scaleId" class="select select-sm select-bordered flex-1">
        <template v-for="g in SCALE_GROUPS" :key="g.id">
          <option disabled class="font-bold">{{ groupLabel(g) }}</option>
          <option v-for="entry in g.scales" :key="entry.id" :value="entry.id">
            {{ scaleLabel(entry) }}
          </option>
        </template>
      </select>
    </div>

    <!-- 中间区：侧栏 + 详情 -->
    <div class="flex flex-1 min-h-0">
      <!-- 左侧栏：根音固定区 + 列表区独立滚动（sticky 分组标题） -->
      <aside
        class="hidden md:flex w-60 lg:w-72 shrink-0 flex-col min-h-0 border-r border-base-300 bg-base-200"
      >
        <!-- 根音：固定不滚 -->
        <div class="shrink-0 p-3">
          <div class="mb-1.5 text-xs font-semibold opacity-60">
            {{ t("scaleExplorer.root") }}
          </div>
          <div class="grid grid-cols-6 gap-1">
            <button
              v-for="r in ROOTS"
              :key="r"
              class="btn btn-xs font-mono"
              :class="r === root ? 'btn-primary' : 'btn-soft'"
              @click="root = r"
            >
              {{ displayRoot(r) }}
            </button>
          </div>
        </div>
        <div class="divider my-0 shrink-0" />
        <!-- 音阶列表：唯一滚动容器；单 menu + menu-title 组头（sticky 于 li 上生效） -->
        <div class="flex-1 min-h-0 overflow-y-auto">
          <ul class="menu menu-sm w-full px-2 pb-3 gap-0.5">
            <template v-for="group in SCALE_GROUPS" :key="group.id">
              <li
                class="menu-title sticky top-0 z-10 bg-base-200 text-[0.6875rem] uppercase tracking-wider opacity-50 pt-3"
              >
                {{ groupLabel(group) }}
              </li>
              <li v-for="entry in group.scales" :key="entry.id">
                <a
                  :class="
                    entry.id === scaleId ? 'menu-active font-semibold' : ''
                  "
                  :aria-current="entry.id === scaleId ? 'true' : undefined"
                  @click="scaleId = entry.id"
                >
                  {{ scaleLabel(entry) }}
                </a>
              </li>
            </template>
          </ul>
        </div>
      </aside>

      <!-- 右侧详情区：独立滚动 -->
      <div
        class="flex-1 min-w-0 overflow-y-auto p-3 sm:p-4 lg:p-5 space-y-4 sm:space-y-5"
      >
        <!-- ① 标题行 + 试听控制 -->
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2
            class="text-2xl lg:text-3xl font-bold leading-tight min-w-0 truncate"
          >
            {{ displayRoot(root) }}
            {{ scaleLabel(scaleInfo.def) }}
          </h2>
          <div class="join">
            <select
              v-model.number="octave"
              class="join-item select select-sm select-bordered"
              :title="t('scaleExplorer.octave')"
            >
              <option :value="3">C3</option>
              <option :value="4">C4</option>
              <option :value="5">C5</option>
            </select>
            <button
              class="join-item btn btn-sm btn-outline"
              :disabled="playing"
              @click="play('up')"
            >
              {{ t("scaleExplorer.action.playUp") }}
            </button>
            <button
              class="join-item btn btn-sm btn-outline"
              :disabled="playing"
              @click="play('down')"
            >
              {{ t("scaleExplorer.action.playDown") }}
            </button>
            <button
              class="join-item btn btn-sm btn-primary"
              :disabled="playing"
              @click="play('both')"
            >
              {{ t("scaleExplorer.action.playBoth") }}
            </button>
            <button
              v-if="playing"
              class="join-item btn btn-sm btn-error"
              @click="stop"
            >
              {{ t("scaleExplorer.action.stop") }}
            </button>
          </div>
        </div>

        <!-- ② 音符 chips -->
        <div class="flex flex-wrap items-center gap-2">
          <span
            v-for="(note, i) in scaleInfo.pcNotes"
            :key="note"
            class="inline-flex size-9 sm:size-11 items-center justify-center rounded-lg font-mono text-base sm:text-lg font-bold"
            :class="
              i === 0
                ? 'bg-primary text-primary-content'
                : 'bg-secondary/15 text-base-content'
            "
          >
            {{ displayRoot(note) }}
          </span>
        </div>

        <!-- ③ 双公式：左竖线强调 -->
        <div class="space-y-2.5">
          <div class="border-l-2 border-primary/30 pl-3">
            <div class="mb-1 text-xs font-semibold opacity-60">
              {{ t("scaleExplorer.intervalFormula") }}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <template v-for="(interval, i) in scaleInfo.intervals" :key="i">
                <span v-if="i > 0" class="opacity-30 text-xs">–</span>
                <span class="badge badge-soft badge-sm">
                  {{ intervalLabel(interval) }}
                </span>
              </template>
            </div>
          </div>
          <div class="border-l-2 border-primary/30 pl-3">
            <div class="mb-1 text-xs font-semibold opacity-60">
              {{ t("scaleExplorer.semitoneFormula") }}
            </div>
            <div class="flex flex-wrap items-center gap-1.5 font-mono">
              <template v-for="(s, i) in semitoneFormula" :key="i">
                <span v-if="i > 0" class="opacity-30 text-xs">–</span>
                <kbd class="kbd kbd-sm">{{ s }}</kbd>
              </template>
            </div>
          </div>
        </div>

        <!-- ④ 五线谱：固定拼写（谱线不随调号偏移），四分音符自动均分 -->
        <div class="card card-border bg-base-100">
          <div class="card-body p-3 sm:p-5">
            <Notation
              class="mx-auto w-full"
              :notes="notationNotes"
              :key-signature="keySignature"
              staff-clef="treble"
              sequential
            />
          </div>
        </div>

        <!-- ⑤ 键盘：两八度 + 音名标签；PianoKeyboard 根元素内联 height:100%，外层必须定高 -->
        <div class="card card-border bg-base-100">
          <div class="card-body p-3 sm:p-5">
            <div class="h-44 sm:h-56">
              <PianoKeyboard
                :keyboard="keyboardSettings"
                :targets="midiNotes"
                :played="currentMidi === null ? [] : [currentMidi]"
                clickable
                @note-click="playOneNote"
              />
            </div>
          </div>
        </div>

        <!-- 空态（正常清单下不出现，防御性兜底） -->
        <div v-if="scaleInfo.empty" class="alert alert-warning">
          {{ t("scaleExplorer.empty") }}
        </div>
      </div>
    </div>
  </div>
</template>
