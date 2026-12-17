<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch, watchEffect } from "vue";
import type { Application, Container } from "pixi.js";
import type { KeyboardRenderer } from "@/views/WaterfallPiano/engine/KeyboardRenderer";
import type { KeyboardSettings } from "@/types/settings";
import { Event } from "@/utils/delegate";
import { getCanvasDpr, chordNotesToMidi, toKeyboardConfig } from "./utils";
export interface NoteEventArgs {
  midi: number;
}
interface ChordLike {
  notes?: string[];
}
interface Props {
  id?: string;
  className?: string;
  keyboard?: KeyboardSettings;
  played?: number[];
  sustained?: number[];
  midi?: number[];
  targets?: number[] | null;
  /** 作答结果着色：正确（绿）/ 错误（红）/ 漏选（黄） */
  correct?: number[];
  wrong?: number[];
  missing?: number[];
  chord?: ChordLike;
  clickable?: boolean;
  sustainMode?: boolean;
}
const props = withDefaults(defineProps<Props>(), {
  id: undefined,
  className: undefined,
  keyboard: () => ({
    skin: "coral",
    from: "C3",
    to: "B5",
    label: "none",
    keyName: "none",
    keyInfo: "none",
    fadeOutDuration: 0,
    textOpacity: 0.5,
    displaySustained: false,
    wrap: false,
    sizes: { radius: 1, height: 5, ratio: 0.6, bevel: true },
    colors: {
      white: "#FBF8F3",
      black: "#2B2020",
      played: "#FF5C5C",
      wrapped: "#800000",
      sustained: "#777777",
    },
  }),
  played: () => [],
  sustained: () => [],
  midi: () => [],
  targets: null,
  correct: () => [],
  wrong: () => [],
  missing: () => [],
  chord: undefined,
  clickable: false,
  sustainMode: false,
});
const emit = defineEmits<{
  noteClick: [midi: number];
  noteOn: [midi: number];
  noteOff: [midi: number];
}>();
const events = {
  noteClick: new Event<NoteEventArgs>(),
  noteOn: new Event<NoteEventArgs>(),
  noteOff: new Event<NoteEventArgs>(),
};
defineExpose({ events });
function triggerNoteClick(midi: number): void {
  emit("noteClick", midi);
  events.noteClick.internalInvoke({ midi });
}
function triggerNoteOn(midi: number): void {
  emit("noteOn", midi);
  events.noteOn.internalInvoke({ midi });
}
function triggerNoteOff(midi: number): void {
  emit("noteOff", midi);
  events.noteOff.internalInvoke({ midi });
}
const containerRef = ref<HTMLDivElement | null>(null);
let renderer: KeyboardRenderer | null = null;
let pixiApp: Application | null = null;
let pixiContainer: Container | null = null;
let resizeObserver: ResizeObserver | null = null;
let themeObserver: MutationObserver | null = null;
let rafId: number | null = null;
let resizeRafId: number | null = null;
let disposed = false;
const sustainedNotes = new Set<number>();
let lastActiveSnapshot = "";
function applyHighlights(): void {
  if (!renderer) return;
  const list = (notes?: number[] | null) => (notes ?? []).join(",");
  const current = [
    list(props.played),
    list(props.sustained),
    list(props.midi),
    list(props.targets),
    list(props.correct),
    list(props.wrong),
    list(props.missing),
    [...sustainedNotes].sort((a, b) => a - b).join(","),
  ].join("|");
  const chordKey = props.chord?.notes?.join(",") ?? "";
  const snapshot = `${current}|${chordKey}`;
  if (snapshot === lastActiveSnapshot) return;
  lastActiveSnapshot = snapshot;
  renderer.clearAllHighlights();
  const highlight = (
    notes: number[] | null | undefined,
    tone: "active" | "correct" | "wrong" | "missing" = "active",
  ) => {
    if (!notes?.length) return;
    for (const midi of notes) renderer!.highlightNote(midi, tone);
  };
  highlight(props.played);
  highlight(props.sustained);
  highlight(props.targets);
  highlight(props.midi);
  const hintMidi = [
    ...(props.played ?? []),
    ...(props.sustained ?? []),
    ...(props.midi ?? []),
    ...(props.targets ?? []),
  ];
  highlight(
    chordNotesToMidi(
      props.chord?.notes ?? [],
      renderer.getVisibleRange().from,
      renderer.getVisibleRange().to,
      hintMidi,
    ),
  );
  if (sustainedNotes.size > 0) {
    for (const midi of sustainedNotes) renderer.highlightNote(midi);
  }
  // 语义着色放最后，覆盖同音的默认高亮
  highlight(props.correct, "correct");
  highlight(props.wrong, "wrong");
  highlight(props.missing, "missing");
  renderer.render();
  pixiApp?.render();
}
function scheduleRender(): void {
  if (rafId !== null) return;
  rafId = requestAnimationFrame(() => {
    rafId = null;
    applyHighlights();
  });
}
function onPointerDown(e: PointerEvent): void {
  if (!renderer || !props.clickable) return;
  e.preventDefault();
  const target = e.currentTarget as HTMLElement;
  const rect = target.getBoundingClientRect();
  const midi = renderer.xToMidi(e.clientX - rect.left, e.clientY - rect.top);
  if (midi === null) return;
  target.setPointerCapture(e.pointerId);
  if (props.sustainMode) {
    sustainedNotes.add(midi);
    triggerNoteOn(midi);
  } else {
    triggerNoteClick(midi);
  }
  scheduleRender();
}
function releasePointer(e: PointerEvent): void {
  if (!renderer) return;
  if (sustainedNotes.size > 0) {
    for (const midi of sustainedNotes) triggerNoteOff(midi);
    sustainedNotes.clear();
  }
  const target = e.currentTarget as HTMLElement;
  if (target?.hasPointerCapture(e.pointerId)) {
    target.releasePointerCapture(e.pointerId);
  }
  scheduleRender();
}
onMounted(async () => {
  disposed = false;
  if (!containerRef.value) return;
  const rect = containerRef.value.getBoundingClientRect();
  const canvasW = Math.max(1, Math.ceil(rect.width));
  const canvasH = Math.max(1, Math.ceil(rect.height));
  const [{ Application, Container }, { KeyboardRenderer }] = await Promise.all([
    import("./pixiRuntime"),
    import("@/views/WaterfallPiano/engine/KeyboardRenderer"),
  ]);
  if (disposed || !containerRef.value) return;
  pixiApp = new Application();
  await pixiApp.init({
    width: canvasW,
    height: canvasH,
    antialias: true,
    backgroundAlpha: 0,
    preference: "webgl",
    resolution: window.devicePixelRatio,
    autoDensity: true,
    autoStart: false,
  });
  if (disposed || !containerRef.value) {
    pixiApp.destroy(false, { children: true });
    pixiApp = null;
    return;
  }
  containerRef.value.appendChild(pixiApp.canvas);
  pixiContainer = new Container();
  pixiApp.stage.addChild(pixiContainer);
  renderer = new KeyboardRenderer();
  renderer.init(
    pixiContainer,
    pixiApp.renderer,
    toKeyboardConfig(props.keyboard),
  );
  const dpr = getCanvasDpr();
  renderer.resize(canvasW, canvasH, dpr);
  applyHighlights();
  resizeObserver = new ResizeObserver(() => {
    if (resizeRafId !== null) return;
    resizeRafId = requestAnimationFrame(() => {
      resizeRafId = null;
      if (!containerRef.value || !renderer || !pixiApp) return;
      const r = containerRef.value.getBoundingClientRect();
      const d = getCanvasDpr();
      const newW = Math.max(1, Math.ceil(r.width));
      const newH = Math.max(1, Math.ceil(r.height));
      pixiApp.renderer.resize(newW, newH);
      renderer.resize(newW, newH, d);
      lastActiveSnapshot = "";
      scheduleRender();
    });
  });
  resizeObserver.observe(containerRef.value);
  themeObserver = new MutationObserver(() => {
    if (!renderer || !props.keyboard) return;
    renderer.setKeyboardConfig(toKeyboardConfig(props.keyboard));
    lastActiveSnapshot = "";
    scheduleRender();
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "class"],
  });
});
onUnmounted(() => {
  disposed = true;
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (resizeRafId !== null) cancelAnimationFrame(resizeRafId);
  resizeObserver?.disconnect();
  resizeObserver = null;
  themeObserver?.disconnect();
  themeObserver = null;
  renderer?.dispose();
  renderer = null;
  try {
    pixiApp?.destroy(false, { children: true });
  } catch (e) {
    console.warn("[PianoKeyboard] pixiApp.destroy failed:", e);
  }
  pixiApp = null;
  pixiContainer = null;
  sustainedNotes.clear();
});
watchEffect(() => {
  const _deps = [
    props.played,
    props.sustained,
    props.midi,
    props.targets,
    props.correct,
    props.wrong,
    props.missing,
    props.chord,
  ] as const;
  void _deps;
  scheduleRender();
});
watch(
  () => props.keyboard,
  (kb) => {
    if (!renderer) return;
    renderer.setKeyboardConfig(toKeyboardConfig(kb));
    lastActiveSnapshot = "";
    scheduleRender();
  },
  { deep: true },
);
</script>
<template>
  <div
    ref="containerRef"
    :id="id"
    :class="className"
    style="width: 100%; height: 100%; position: relative"
    :style="{
      touchAction: clickable ? 'none' : 'auto',
      cursor: clickable ? 'pointer' : 'default',
    }"
    @pointerdown="onPointerDown"
    @pointerup="releasePointer"
    @pointercancel="releasePointer"
    @pointerleave="releasePointer"
  />
</template>
