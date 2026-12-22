import { computed, onUnmounted, ref, shallowRef, watch, type Ref } from "vue";
import type { OpenSheetMusicDisplay } from "opensheetmusicdisplay";
import { useOsmd } from "@/views/ScoreScroll/composables/useOsmd";
import {
  useScoreSync,
  type ScoreSyncViewport,
} from "@/views/ScoreScroll/composables/useScoreSync";
import {
  beatToSeconds,
  type TempoSegment,
} from "@/views/ScoreScroll/utils/beatMap";
import { useScore3dStore } from "../stores/Score3D";
import type { Score3dEngine } from "../engine/Score3dEngine";
import { buildScoreTempoMap } from "../engine/scoreModel";
import { DEFAULT_GLOW_PARAMS } from "../constants";
import type { StaffBand, TimeXPoint, VoiceEvent } from "../types";
const UNIT_IN_PX = 10;
const BAND_Y_MARGIN_PX = 6;
function extractStaffBands(
  instance: OpenSheetMusicDisplay,
  trackOfStaff: Map<number, number>,
): StaffBand[] {
  const scale = UNIT_IN_PX;
  const bands: StaffBand[] = [];
  for (const page of instance.GraphicSheet.MusicPages) {
    for (const system of page.MusicSystems) {
      system.GraphicalMeasures.forEach((staffMeasures, staffIndex) => {
        if (staffMeasures.length === 0) return;
        let yTop = Infinity;
        let yBottom = -Infinity;
        let x0 = Infinity;
        let x1 = -Infinity;
        for (const measure of staffMeasures) {
          const ps = measure.PositionAndShape;
          yTop = Math.min(yTop, (ps.AbsolutePosition.y + ps.BorderTop) * scale);
          yBottom = Math.max(
            yBottom,
            (ps.AbsolutePosition.y + ps.BorderBottom) * scale,
          );
          x0 = Math.min(x0, (ps.AbsolutePosition.x + ps.BorderLeft) * scale);
          x1 = Math.max(x1, (ps.AbsolutePosition.x + ps.BorderRight) * scale);
        }
        if (!Number.isFinite(yTop)) return;
        bands.push({
          trackIndex: trackOfStaff.get(staffIndex) ?? -1,
          yTop: yTop - BAND_Y_MARGIN_PX,
          yBottom: yBottom + BAND_Y_MARGIN_PX,
          x0,
          x1,
        });
      });
    }
  }
  return bands;
}
export function useScore3dEngine(container: Ref<HTMLElement | undefined>) {
  const engineRef = shallowRef<Score3dEngine | null>(null);
  const loaded = ref(false);
  const error = ref<string | null>(null);
  const building = ref(false);
  const {
    loadScore,
    loading: osmdLoading,
    primitives,
    osmd,
  } = useOsmd(container);
  const viewport = ref<ScoreSyncViewport | null>(null);
  const scanlinePosition = ref(50);
  const {
    playbackState: state,
    currentTime,
    duration,
    play,
    pause,
    stop,
    seek,
    setScoreData,
  } = useScoreSync({ viewport, scanlinePosition });
  const loading = computed(() => osmdLoading.value || building.value);
  const score3dStore = useScore3dStore();
  watch(
    () => score3dStore.backgroundColor,
    (color) => engineRef.value?.setBackground(color),
  );
  let engineWaiters: Array<(engine: Score3dEngine | null) => void> = [];
  function waitEngine(): Promise<Score3dEngine | null> {
    if (engineRef.value) return Promise.resolve(engineRef.value);
    return new Promise((resolve) => {
      engineWaiters.push(resolve);
    });
  }
  function onEngineReady(engine: Score3dEngine): void {
    engineRef.value = engine;
    engine.frameCallback = () => currentTime.value;
    engine.setBackground(score3dStore.backgroundColor);
    for (const resolve of engineWaiters) resolve(engine);
    engineWaiters = [];
  }
  async function load(file: File): Promise<void> {
    if (loading.value) return;
    error.value = null;
    building.value = true;
    try {
      // 引擎（three.js）按需加载：用户可能在引擎就绪前就选了文件，这里等待而不是丢弃
      const engine = await waitEngine();
      if (!engine) return;
      const buffer = await file.arrayBuffer();
      const result = await loadScore(buffer);
      if (!result) return;
      const tempoMap = buildScoreTempoMap(result.tempoMarks, result.defaultBpm);
      const staffs = [
        ...new Set(result.notes.map((n) => n.staffIndex ?? 0)),
      ].sort((a, b) => a - b);
      const trackOfStaff = new Map(staffs.map((staff, i) => [staff, i]));
      const noteX: TimeXPoint[] = result.notes
        .map((n) => ({
          t: beatToSeconds(tempoMap as TempoSegment[], n.beat),
          x: n.x,
          trackIndex: trackOfStaff.get(n.staffIndex ?? 0) ?? 0,
        }))
        .sort((a, b) => a.t - b.t);
      const instance = osmd.value;
      const bands = instance ? extractStaffBands(instance, trackOfStaff) : [];
      const eventMap = new Map<string, VoiceEvent>();
      for (const n of result.notes) {
        const t = beatToSeconds(tempoMap as TempoSegment[], n.beat);
        const trackIndex = trackOfStaff.get(n.staffIndex ?? 0) ?? 0;
        const key = `${trackIndex}:${Math.round(t * 1e4)}`;
        let ev = eventMap.get(key);
        if (!ev) {
          ev = { t, trackIndex, notes: [] };
          eventMap.set(key, ev);
        }
        ev.notes.push({ x: n.x, y: n.y + n.height / 2 });
      }
      const voiceEvents = [...eventMap.values()].sort((a, b) => a.t - b.t);
      for (const ev of voiceEvents) {
        ev.notes.sort((a, b) => a.y - b.y);
      }
      const { GlyphSceneStrategy } =
        await import("../engine/GlyphSceneStrategy");
      const strategy = new GlyphSceneStrategy({
        prims: primitives.items,
        bands,
        noteX,
        voiceEvents,
        glow: DEFAULT_GLOW_PARAMS,
      });
      engine.setStrategy(strategy);
      engine.frameCallback = () => currentTime.value;
      building.value = true;
      await strategy.ready;
      if (engineRef.value !== engine) return; // 期间被卸载
      building.value = false;
      setScoreData({
        notes: result.notes,
        systems: result.systems,
        measures: result.measures,
        tempoMarks: result.tempoMarks,
        defaultBpm: result.defaultBpm,
      });
      loaded.value = true;
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e);
      loaded.value = false;
    } finally {
      building.value = false;
    }
  }
  function recenter(): void {
    engineRef.value?.recenterToPlayhead();
  }
  onUnmounted(() => {
    stop();
    for (const resolve of engineWaiters) resolve(null);
    engineWaiters = [];
    engineRef.value?.dispose();
    engineRef.value = null;
  });
  return {
    state,
    currentTime,
    duration,
    loaded,
    loading,
    error,
    onEngineReady,
    load,
    play,
    pause,
    stop,
    seek,
    recenter,
  };
}
