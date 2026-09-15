<template>
  <div
    ref="menuEl"
    class="card fixed z-[80] bg-base-100 p-0 shadow-xl"
    :style="{ left: `${clamped.x}px`, top: `${clamped.y}px` }"
    @click.stop
  >
    <ul class="menu w-52 p-1 text-sm">
      <!-- 和弦 -->
      <li>
        <details>
          <summary>{{ t("chordSheet.chord") }}</summary>
          <ul>
            <li>
              <details>
                <summary>{{ t("chordSheet.root") }}</summary>
                <ul class="max-h-56 overflow-y-auto">
                  <li v-for="r in ROOTS" :key="r">
                    <a @click="applyRoot(r)">{{ r }}</a>
                  </li>
                </ul>
              </details>
            </li>
            <li>
              <details>
                <summary>{{ t("chordSheet.quality") }}</summary>
                <ul class="max-h-56 overflow-y-auto">
                  <li>
                    <a @click="applyQuality('')">{{ t("chordSheet.maj") }}</a>
                  </li>
                  <li v-for="q in QUALITY_OPTIONS" :key="q">
                    <a @click="applyQuality(q)">{{ q }}</a>
                  </li>
                </ul>
              </details>
            </li>
            <li><a @click="applyNC()">N.C.</a></li>
            <li>
              <a @click="toggleParen()">{{ t("chordSheet.paren") }}</a>
            </li>
          </ul>
        </details>
      </li>
      <!-- 拍号 -->
      <li>
        <details>
          <summary>{{ t("chordSheet.timeSig") }}</summary>
          <ul class="max-h-56 overflow-y-auto">
            <li v-for="ts in TIME_SIGS" :key="ts.value">
              <a @click="applyTimeSig(ts.value)">{{ ts.label }}</a>
            </li>
          </ul>
        </details>
      </li>
      <!-- 小节 -->
      <li>
        <details>
          <summary>{{ t("chordSheet.measure") }}</summary>
          <ul>
            <li>
              <a @click="act(() => store.insertMeasureAt(mi))">{{
                t("chordSheet.insertMeasure")
              }}</a>
            </li>
            <li>
              <a @click="act(() => store.duplicateMeasureAt(mi))">{{
                t("chordSheet.duplicateMeasure")
              }}</a>
            </li>
            <li>
              <a
                @click="act(() => store.deleteMeasureAt(mi))"
                class="text-error"
                >{{ t("chordSheet.deleteMeasure") }}</a
              >
            </li>
            <li>
              <a @click="toggleOpenBar('{')">{{
                t("chordSheet.repeatStart")
              }}</a>
            </li>
            <li>
              <a @click="toggleCloseBar('}')">{{
                t("chordSheet.repeatEnd")
              }}</a>
            </li>
            <li>
              <a @click="toggleOpenBar('[')">{{
                t("chordSheet.doubleOpen")
              }}</a>
            </li>
            <li>
              <a @click="toggleCloseBar(']')">{{
                t("chordSheet.doubleClose")
              }}</a>
            </li>
            <li>
              <a @click="toggleCloseBar('Z')">{{ t("chordSheet.finalBar") }}</a>
            </li>
            <li>
              <a @click="cycleEnding()">{{ t("chordSheet.ending") }}</a>
            </li>
          </ul>
        </details>
      </li>
      <!-- 记号 -->
      <li>
        <details>
          <summary>{{ t("chordSheet.marks") }}</summary>
          <ul>
            <li>
              <a @click="askInput('section')">{{ t("chordSheet.section") }}</a>
            </li>
            <li><a @click="mark({ type: 'segno' })">Segno</a></li>
            <li><a @click="mark({ type: 'coda' })">Coda</a></li>
            <li>
              <a @click="mark({ type: 'fermata' })">{{
                t("chordSheet.fermata")
              }}</a>
            </li>
            <li>
              <a @click="mark({ type: 'stop' })">{{ t("chordSheet.stop") }}</a>
            </li>
            <li>
              <a @click="askInput('text')">{{ t("chordSheet.text") }}</a>
            </li>
          </ul>
        </details>
      </li>
      <!-- 选区操作（有范围选区时可用） -->
      <li
        v-if="store.cellSelection"
        :class="{ disabled: !hasChordInSelection }"
      >
        <a @click="act(() => store.fillSelectionWithFirst())">{{
          t("chordSheet.fillFirst")
        }}</a>
      </li>
      <!-- 内联输入：段落字母 / 谱上文本 -->
      <template v-if="inputKind">
        <li class="pointer-events-none">
          <hr class="my-1 border-base-content/10" />
        </li>
        <li class="flex items-center gap-1 px-2 py-1">
          <input
            ref="inputEl"
            v-model="inputValue"
            class="input input-xs w-full"
            :placeholder="
              inputKind === 'section'
                ? t('chordSheet.sectionPlaceholder')
                : t('chordSheet.textPlaceholder')
            "
            @keyup.enter="applyInput"
            @keyup.escape="close"
          />
          <button class="btn btn-primary btn-xs" @click="applyInput">
            <Icon name="check" :size="12" />
          </button>
        </li>
      </template>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import Icon from "@/components/Icon/Icon.vue";
import type { MeasureMark, TimeSignature } from "../domain/types";
import { useChordSheetStore } from "../stores/chordSheet";

const props = defineProps<{ pos: { x: number; y: number } }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const store = useChordSheetStore();

const ROOTS = [
  "C",
  "C#",
  "Db",
  "D",
  "D#",
  "Eb",
  "E",
  "F",
  "F#",
  "Gb",
  "G",
  "G#",
  "Ab",
  "A",
  "A#",
  "Bb",
  "B",
];

/** 常用质量后缀（tonal 标准记号子集）。 */
const QUALITY_OPTIONS: readonly string[] = [
  "m",
  "7",
  "m7",
  "maj7",
  "6",
  "m6",
  "9",
  "maj9",
  "m9",
  "11",
  "13",
  "m11",
  "m13",
  "69",
  "7b9",
  "7#9",
  "7#5",
  "7b5",
  "7#11",
  "7b13",
  "7sus4",
  "sus4",
  "sus2",
  "add9",
  "m7b5",
  "dim",
  "dim7",
  "aug",
  "mMaj7",
  "mMaj9",
  "m#5",
  "m69",
];

const TIME_SIGS: { value: TimeSignature; label: string }[] = [
  { value: "T44", label: "4/4" },
  { value: "T34", label: "3/4" },
  { value: "T24", label: "2/4" },
  { value: "T54", label: "5/4" },
  { value: "T64", label: "6/4" },
  { value: "T74", label: "7/4" },
  { value: "T38", label: "3/8" },
  { value: "T58", label: "5/8" },
  { value: "T68", label: "6/8" },
  { value: "T78", label: "7/8" },
  { value: "T98", label: "9/8" },
  { value: "T12", label: "12/8" },
  { value: "T22", label: "2/2" },
  { value: "T32", label: "3/2" },
];

const mi = computed(() => store.selectedCell?.measureIndex ?? 0);
const cell = computed(() => store.selectedCell);
const measure = computed(
  () => store.currentSong?.progression[mi.value] ?? null,
);
const unit = computed(() => {
  const u = cell.value?.unitIndex;
  if (!measure.value || u === undefined || u >= measure.value.units.length)
    return null;
  return measure.value.units[u] ?? null;
});
const unitRoot = computed(() => {
  if (!unit.value || unit.value.isNC) return "C";
  const s = unit.value.symbol;
  return s.length > 1 && (s[1] === "#" || s[1] === "b")
    ? s.slice(0, 2)
    : s.slice(0, 1);
});
const hasChordInSelection = computed(() => {
  const sel = store.cellSelection;
  if (!sel) return false;
  return Boolean(
    store.currentSong?.progression[sel.start.measureIndex]?.units[
      sel.start.unitIndex
    ],
  );
});

/** 对光标单元格应用和弦；若光标在小节末空位则追加。 */
function withUnit(fn: (symbol: string) => string, nc = false): void {
  if (!cell.value) return;
  if (unit.value) {
    store.updateSelectedUnit({ symbol: fn(unitRoot.value), isNC: nc });
  } else {
    store.addUnitAtSelected({
      symbol: fn("C"),
      beats: 1,
      isNC: nc || undefined,
    });
  }
  close();
}

function applyRoot(root: string): void {
  withUnit(() => {
    // 保留原质量后缀（原根音去掉升降号后的部分）
    const suffix =
      unit.value && !unit.value.isNC
        ? unit.value.symbol.slice(unitRoot.value.length)
        : "";
    return root + suffix;
  });
}

function applyQuality(q: string): void {
  withUnit((root) => root + q);
}

function applyNC(): void {
  withUnit(() => "", true);
}

function toggleParen(): void {
  if (!unit.value) return;
  store.updateSelectedUnit({ parenthesized: !unit.value.parenthesized });
  close();
}

function applyTimeSig(ts: TimeSignature): void {
  store.setMeasureTimeSignature(mi.value, ts);
  close();
}

function act(fn: () => void): void {
  fn();
  close();
}

function toggleOpenBar(bar: "[" | "{"): void {
  act(() =>
    store.editSelectedMeasure((m) => {
      m.openBar = m.openBar === bar ? undefined : bar;
    }),
  );
}

function toggleCloseBar(bar: "]" | "}" | "Z"): void {
  act(() =>
    store.editSelectedMeasure((m) => {
      m.closeBar = m.closeBar === bar ? undefined : bar;
    }),
  );
}

function cycleEnding(): void {
  act(() =>
    store.editSelectedMeasure((m) => {
      m.ending =
        m.ending === "1"
          ? "2"
          : m.ending === "2"
            ? "3"
            : m.ending === "3"
              ? undefined
              : "1";
    }),
  );
}

function mark(mark: MeasureMark): void {
  act(() => store.addMarkToSelected(mark));
}

// ---- 内联输入 ----
const inputKind = ref<"section" | "text" | null>(null);
const inputValue = ref("");
const inputEl = ref<HTMLInputElement | null>(null);

function askInput(kind: "section" | "text"): void {
  inputKind.value = kind;
  inputValue.value = "";
  void nextTick(() => inputEl.value?.focus());
}

function applyInput(): void {
  const value = inputValue.value.trim();
  if (value && inputKind.value === "section") {
    store.addMarkToSelected({ type: "section", letter: value });
  } else if (value && inputKind.value === "text") {
    store.addMarkToSelected({ type: "text", text: inputValue.value });
  }
  close();
}

function close(): void {
  emit("close");
}

// 视口 clamp
const clamped = computed(() => ({
  x: Math.min(props.pos.x, window.innerWidth - 224),
  y: Math.min(props.pos.y, window.innerHeight - 320),
}));

function onDocClick(): void {
  close();
}

function onKeydown(e: KeyboardEvent): void {
  if (e.key === "Escape") close();
}

onMounted(() => {
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onKeydown);
});
onUnmounted(() => {
  document.removeEventListener("click", onDocClick);
  document.removeEventListener("keydown", onKeydown);
});
</script>
