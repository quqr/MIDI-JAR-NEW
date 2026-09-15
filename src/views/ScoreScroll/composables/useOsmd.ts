import { ref, shallowRef, type Ref } from "vue";
import type {
  OpenSheetMusicDisplay,
  GraphicalMeasure,
  SourceMeasure,
} from "opensheetmusicdisplay";
import { createLogger } from "@/utils/logger";
import {
  PrimitiveIndex,
  markNoteheadPrimitives,
  parseSvgTopLevel,
  type ParseStats,
} from "../utils/primitives";
import type {
  ScoreMeasureInfo,
  ScoreMetaInfo,
  ScoreNoteInfo,
  ScoreSystemInfo,
} from "../types";
const logger = createLogger("useOsmd");
const UNIT_IN_PX = 10;
const RENDER_BATCH_MEASURES = 24;
const PARSE_SLICE_NODES = 1500;
const DARK_COLOR_MUSIC = "#d4d4d8";
const DARK_COLOR_STAFFLINE = "#71717a";
const DARK_COLOR_LABEL = "#a1a1aa";
const LIGHT_COLOR_MUSIC = "#000000";
const LIGHT_COLOR_STAFFLINE = "#000000";
const LIGHT_COLOR_LABEL = "#000000";
const MAJOR_KEY_NAMES = [
  "Cb",
  "Gb",
  "Db",
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
];
const MINOR_KEY_NAMES = [
  "Ab",
  "Eb",
  "Bb",
  "F",
  "C",
  "G",
  "D",
  "A",
  "E",
  "B",
  "F#",
  "C#",
  "G#",
  "D#",
  "A#",
];
export interface ScoreTempoMark {
  beat: number;
  bpm: number;
}
export interface OsmdLoadResult {
  notes: ScoreNoteInfo[];
  meta: ScoreMetaInfo;
  systems: ScoreSystemInfo[];
  measures: ScoreMeasureInfo[];
  tempoMarks: ScoreTempoMark[];
  defaultBpm: number;
  contentWidthPx: number;
  contentHeightPx: number;
}
function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
export function useOsmd(container: Ref<HTMLElement | undefined>) {
  const loading = ref(false);
  const error = ref<string | null>(null);
  const ready = ref(false);
  const zoom = ref(1);
  const osmd = shallowRef<OpenSheetMusicDisplay | null>(null);
  const FIXED_MUSIC_FONT = "Bravura";
  let darkMode = false;
  let loadSession = 0;
  const primitives = new PrimitiveIndex();
  const primitivesVersion = ref(0);
  let statsTotal: ParseStats | null = null;
  let statsLogged = false;
  async function ensureInstance(): Promise<OpenSheetMusicDisplay | null> {
    if (osmd.value) return osmd.value;
    if (!container.value) return null;
    try {
      const { OpenSheetMusicDisplay: OSMD } =
        await import("opensheetmusicdisplay");
      const instance = new OSMD(container.value, {
        backend: "svg",
        autoResize: false,
        followCursor: false,
        pageFormat: "Endless",
        renderSingleHorizontalStaffline: true,
      });
      instance.setLogLevel("warn");
      instance.EngravingRules.RenderTitle = false;
      instance.EngravingRules.RenderSubtitle = false;
      instance.EngravingRules.RenderLyricist = false;
      instance.EngravingRules.RenderComposer = false;
      osmd.value = instance;
      return instance;
    } catch (e) {
      logger.error("OSMD 实例创建失败: " + e);
      error.value = String(e);
      return null;
    }
  }
  function applyThemeColors(instance: OpenSheetMusicDisplay): void {
    const rules = instance.EngravingRules;
    rules.applyDefaultColorMusic(
      darkMode ? DARK_COLOR_MUSIC : LIGHT_COLOR_MUSIC,
    );
    rules.StaffLineColor = darkMode
      ? DARK_COLOR_STAFFLINE
      : LIGHT_COLOR_STAFFLINE;
    rules.LedgerLineColorDefault = darkMode
      ? DARK_COLOR_STAFFLINE
      : LIGHT_COLOR_STAFFLINE;
    rules.DefaultColorLabel = darkMode ? DARK_COLOR_LABEL : LIGHT_COLOR_LABEL;
    rules.DefaultColorLyrics = darkMode ? DARK_COLOR_LABEL : LIGHT_COLOR_LABEL;
    rules.DefaultColorTitle = darkMode ? DARK_COLOR_LABEL : LIGHT_COLOR_LABEL;
    rules.DefaultColorChordSymbol = darkMode
      ? DARK_COLOR_LABEL
      : LIGHT_COLOR_LABEL;
  }
  function getSvgRoot(instance: OpenSheetMusicDisplay): SVGSVGElement | null {
    const backend = (
      instance as unknown as {
        Backend?: { getSvgElement?: () => SVGSVGElement | null };
      }
    ).Backend;
    const svg = backend?.getSvgElement?.();
    if (svg) return svg;
    return (
      (container.value?.querySelector("svg") as SVGSVGElement | null) ?? null
    );
  }
  function accumulateStats(s: ParseStats): void {
    if (!statsTotal) {
      statsTotal = { ...s };
      return;
    }
    statsTotal.paths += s.paths;
    statsTotal.texts += s.texts;
    statsTotal.rects += s.rects;
    statsTotal.lines += s.lines;
    statsTotal.ellipses += s.ellipses;
    statsTotal.polys += s.polys;
    statsTotal.groups += s.groups;
    statsTotal.skipped += s.skipped;
  }
  function logParseStatsOnce(): void {
    if (statsLogged || !statsTotal) return;
    statsLogged = true;
    const t = statsTotal;
    logger.info(
      `SVG→图元解析完成: path=${t.paths} text=${t.texts} rect=${t.rects} line=${t.lines} ellipse=${t.ellipses} poly=${t.polys} g=${t.groups} 跳过=${t.skipped}`,
    );
  }
  function flushNewSvgNodes(
    instance: OpenSheetMusicDisplay,
    maxNodes: number,
  ): void {
    const svg = getSvgRoot(instance);
    if (!svg || svg.childElementCount === 0) return;
    const res = parseSvgTopLevel(svg, maxNodes);
    if (res.prims.length > 0) {
      primitives.add(res.prims);
      primitivesVersion.value++;
    }
    accumulateStats(res.stats);
    for (const node of res.nodes) {
      node.parentNode?.removeChild(node);
    }
    if (svg.childElementCount === 0) logParseStatsOnce();
  }
  async function renderIncremental(
    instance: OpenSheetMusicDisplay,
    session: number,
  ): Promise<boolean> {
    let result = instance.renderNext({ measures: RENDER_BATCH_MEASURES });
    flushNewSvgNodes(instance, Number.POSITIVE_INFINITY);
    while (!result.done) {
      if (session !== loadSession) return false;
      await nextFrame();
      result = instance.renderNext({ measures: RENDER_BATCH_MEASURES });
      flushNewSvgNodes(instance, Number.POSITIVE_INFINITY);
    }
    return true;
  }
  async function parseAllSvgNodes(
    instance: OpenSheetMusicDisplay,
    session: number,
  ): Promise<boolean> {
    let svg = getSvgRoot(instance);
    while (svg != null && svg.childElementCount > 0) {
      if (session !== loadSession) return false;
      flushNewSvgNodes(instance, PARSE_SLICE_NODES);
      await nextFrame();
      svg = getSvgRoot(instance);
    }
    return true;
  }
  function getTimeSignature(sm: SourceMeasure | undefined): string {
    const ts = sm?.ActiveTimeSignature;
    if (!ts) return "-";
    return `${ts.Numerator}/${ts.Denominator}`;
  }
  function getKeySignature(sm: SourceMeasure | undefined): string {
    try {
      const key = sm?.getKeyInstruction(0);
      if (!key || key.Key === undefined) return "-";
      const isMinor = key.Mode === 1;
      const names = isMinor ? MINOR_KEY_NAMES : MAJOR_KEY_NAMES;
      const tonic = names[key.Key + 7];
      if (!tonic) return "-";
      return isMinor ? `${tonic} 小调` : `${tonic} 大调`;
    } catch {
      return "-";
    }
  }
  function extractMeta(instance: OpenSheetMusicDisplay): ScoreMetaInfo {
    const measures = instance.Sheet.SourceMeasures;
    const first = measures[0];
    return {
      title: instance.Sheet.TitleString || "-",
      barlines: measures.length + 1,
      measures: measures.length,
      timeSignature: getTimeSignature(first),
      keySignature: getKeySignature(first),
    };
  }
  function extractMeasures(
    instance: OpenSheetMusicDisplay,
    z: number,
  ): ScoreMeasureInfo[] {
    const scale = UNIT_IN_PX * z;
    const xByIndex = new Map<number, number>();
    for (const page of instance.GraphicSheet.MusicPages) {
      for (const system of page.MusicSystems) {
        for (const staffMeasures of system.GraphicalMeasures) {
          for (const gm of staffMeasures) {
            const idx = gm.parentSourceMeasure?.measureListIndex ?? -1;
            if (idx < 0 || xByIndex.has(idx)) continue;
            xByIndex.set(idx, gm.PositionAndShape.AbsolutePosition.x * scale);
          }
        }
      }
    }
    return instance.Sheet.SourceMeasures.map((sm, index) => {
      const startBeat = sm.AbsoluteTimestamp.RealValue * 4;
      const endBeat = startBeat + sm.Duration.RealValue * 4;
      return { index, startBeat, endBeat, x: xByIndex.get(index) };
    });
  }
  function extractTempo(instance: OpenSheetMusicDisplay): {
    tempoMarks: ScoreTempoMark[];
    defaultBpm: number;
  } {
    const byBeat = new Map<number, number>();
    const roundBeat = (v: number): number => Math.round(v * 1e6) / 1e6;
    for (const mte of instance.Sheet.TimestampSortedTempoExpressionsList) {
      const bpm = mte.InstantaneousTempo?.TempoInBpm ?? 0;
      if (bpm > 0) byBeat.set(roundBeat(mte.Timestamp.RealValue * 4), bpm);
    }
    for (const sm of instance.Sheet.SourceMeasures) {
      const bpm = sm.TempoInBPM;
      if (Number.isFinite(bpm) && bpm > 0) {
        const beat = roundBeat(sm.AbsoluteTimestamp.RealValue * 4);
        if (!byBeat.has(beat)) byBeat.set(beat, bpm);
      }
    }
    const tempoMarks: ScoreTempoMark[] = [...byBeat.entries()]
      .map(([beat, bpm]) => ({ beat, bpm }))
      .sort((a, b) => a.beat - b.beat);
    const start = instance.Sheet.DefaultStartTempoInBpm;
    const defaultBpm = Number.isFinite(start) && start > 0 ? start : 0;
    return { tempoMarks, defaultBpm };
  }
  function extractSystems(
    instance: OpenSheetMusicDisplay,
    z: number,
  ): {
    systems: ScoreSystemInfo[];
    contentWidthPx: number;
    contentHeightPx: number;
  } {
    const graphic = instance.GraphicSheet;
    const systems: ScoreSystemInfo[] = [];
    const scale = UNIT_IN_PX * z;
    let index = 0;
    let maxRight = 0;
    let maxBottom = 0;
    for (const page of graphic.MusicPages) {
      for (const system of page.MusicSystems) {
        const staff0 = system.GraphicalMeasures[0] ?? [];
        const staffAny =
          staff0.length > 0
            ? staff0
            : (system.GraphicalMeasures.find((m) => m.length > 0) ?? []);
        if (staffAny.length === 0) continue;
        const first = staffAny[0];
        const last = staffAny[staffAny.length - 1];
        const startBeat = first.parentSourceMeasure
          ? first.parentSourceMeasure.AbsoluteTimestamp.RealValue * 4
          : 0;
        const lastEnd = last.parentSourceMeasure
          ? last.parentSourceMeasure.AbsoluteTimestamp.RealValue * 4 +
            last.parentSourceMeasure.Duration.RealValue * 4
          : startBeat;
        let topY = Infinity;
        let bottomY = -Infinity;
        for (const staffMeasures of system.GraphicalMeasures) {
          for (const measure of staffMeasures) {
            const ps = measure.PositionAndShape;
            topY = Math.min(
              topY,
              (ps.AbsolutePosition.y + ps.BorderTop) * scale,
            );
            bottomY = Math.max(
              bottomY,
              (ps.AbsolutePosition.y + ps.BorderBottom) * scale,
            );
            maxRight = Math.max(
              maxRight,
              (ps.AbsolutePosition.x + ps.BorderRight) * scale,
            );
          }
        }
        if (!Number.isFinite(topY)) continue;
        maxBottom = Math.max(maxBottom, bottomY);
        systems.push({
          index: index++,
          startBeat,
          endBeat: lastEnd,
          topY,
          bottomY,
        });
      }
    }
    return { systems, contentWidthPx: maxRight, contentHeightPx: maxBottom };
  }
  function extractNotes(
    instance: OpenSheetMusicDisplay,
    z: number,
  ): ScoreNoteInfo[] {
    const graphic = instance.GraphicSheet;
    const notes: ScoreNoteInfo[] = [];
    const scale = UNIT_IN_PX * z;
    for (const page of graphic.MusicPages) {
      for (const system of page.MusicSystems) {
        system.GraphicalMeasures.forEach((staffMeasures, staffIndex) => {
          for (const measure of staffMeasures) {
            collectMeasureNotes(measure, scale, notes, staffIndex);
          }
        });
      }
    }
    notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
    return notes;
  }
  function collectMeasureNotes(
    measure: GraphicalMeasure,
    scale: number,
    out: ScoreNoteInfo[],
    staffIndex: number,
  ): void {
    const measureIndex = measure.parentSourceMeasure?.measureListIndex ?? 0;
    for (const staffEntry of measure.staffEntries) {
      for (const gve of staffEntry.graphicalVoiceEntries) {
        for (const gn of gve.notes) {
          const src = gn.sourceNote;
          if (!src || src.isRest() || !src.PrintObject) continue;
          const pitch = src.Pitch;
          if (!pitch) continue;
          const midi =
            (pitch.Octave + 1) * 12 +
            pitch.FundamentalNote +
            pitch.AccidentalHalfTones;
          const beat = src.getAbsoluteTimestamp().RealValue * 4;
          const durationBeats = Math.max(0, src.Length.RealValue * 4);
          const ps = gn.PositionAndShape;
          out.push({
            midi,
            beat,
            durationBeats,
            staffIndex,
            measureIndex,
            x: (ps.AbsolutePosition.x + ps.BorderLeft) * scale,
            y: (ps.AbsolutePosition.y + ps.BorderTop) * scale,
            width: (ps.BorderRight - ps.BorderLeft) * scale,
            height: (ps.BorderBottom - ps.BorderTop) * scale,
          });
        }
      }
    }
  }
  function extractAll(
    instance: OpenSheetMusicDisplay,
    z: number,
  ): OsmdLoadResult {
    const { tempoMarks, defaultBpm } = extractTempo(instance);
    const { systems, contentWidthPx, contentHeightPx } = extractSystems(
      instance,
      z,
    );
    const notes = extractNotes(instance, z);
    markNoteheadPrimitives(primitives.items, notes);
    return {
      notes,
      systems,
      measures: extractMeasures(instance, z),
      tempoMarks,
      defaultBpm,
      meta: extractMeta(instance),
      contentWidthPx,
      contentHeightPx,
    };
  }
  async function loadScore(data: ArrayBuffer): Promise<OsmdLoadResult | null> {
    const session = ++loadSession;
    loading.value = true;
    error.value = null;
    ready.value = false;
    try {
      const instance = await ensureInstance();
      if (!instance) throw new Error("渲染容器未就绪");
      if (session !== loadSession) return null;
      instance.EngravingRules.DefaultVexFlowNoteFont = FIXED_MUSIC_FONT;
      applyThemeColors(instance);
      primitives.clear();
      primitivesVersion.value++;
      statsTotal = null;
      statsLogged = false;
      const blob = new Blob([data], { type: "application/xml" });
      await instance.load(blob);
      if (session !== loadSession) return null;
      instance.zoom = zoom.value;
      const completed = await renderIncremental(instance, session);
      if (!completed || !(await parseAllSvgNodes(instance, session))) {
        return null;
      }
      ready.value = true;
      const result = extractAll(instance, zoom.value);
      logger.info(
        `乐谱加载完成: ${result.meta.measures} 小节, ${result.notes.length} 个音符, ${result.tempoMarks.length} 个速度标记`,
      );
      return result;
    } catch (e) {
      if (session !== loadSession) return null; // 已被新会话取代，静默退出
      logger.error("MusicXML 解析失败: " + e);
      error.value = String(e);
      throw e;
    } finally {
      if (session === loadSession) loading.value = false;
    }
  }
  function resetPrimitives(): void {
    primitives.clear();
    primitivesVersion.value++;
    statsTotal = null;
    statsLogged = false;
  }
  async function setDark(dark: boolean): Promise<OsmdLoadResult | null> {
    if (dark === darkMode) return null;
    const instance = osmd.value;
    if (!instance || !instance.IsReadyToRender()) {
      return null;
    }
    const session = ++loadSession;
    loading.value = true;
    try {
      darkMode = dark;
      applyThemeColors(instance);
      instance.render();
      resetPrimitives();
      if (!(await parseAllSvgNodes(instance, session))) return null;
      return extractAll(instance, zoom.value);
    } finally {
      if (session === loadSession) loading.value = false;
    }
  }
  function clear(): void {
    ++loadSession; // 使遗留的渲染/解析会话立即失效
    osmd.value?.clear();
    ready.value = false;
    error.value = null;
    resetPrimitives();
  }
  return {
    osmd,
    loading,
    error,
    ready,
    zoom,
    loadScore,
    setDark,
    clear,
    primitives,
    primitivesVersion,
  };
}
