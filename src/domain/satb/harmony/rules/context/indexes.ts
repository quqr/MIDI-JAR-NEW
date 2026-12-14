import { VOICE_ORDER, type VoiceId } from "../../../model/ids";
import type { NonChordToneRole } from "../../../model/session";
import type {
  AnalysisSlice,
  HarmonyAnalysis,
  MelodyTransition,
  SliceTransition,
} from "../../analysis/types";
import type { ConnectionView, NoteView, SpanView } from "./views";
import {
  buildSpanViewIndex,
  firstIndex,
  sliceAtTick,
  spanAtTick,
} from "./spanViews";
import { buildCadenceViewIndex, type CadenceViewIndex } from "./cadenceViews";
import type { CadenceView } from "./views";

/**
 * 规则查询索引：把分析快照预先分组成规则高频使用的形状。
 * 来源：SATB-Master `harmony/rules/context/indexes.ts`。
 *
 * 与源的差别：源把区段裁剪与终止式视图都写在本文件（411 行）里；目标侧按职责
 * 拆成 `spanViews` / `cadenceViews` 两个模块，本文件只做装配与剩余索引，
 * 对外导出的接口与源一致。
 */

function freezeMapValues<Key, Value>(source: Map<Key, Value[]>) {
  return new Map(
    [...source].map(([key, values]) => [key, Object.freeze(values)] as const),
  ) as ReadonlyMap<Key, readonly Value[]>;
}

export interface HarmonyRuleIndexes extends CadenceViewIndex {
  readonly spanViews: readonly SpanView[];
  readonly spanViewById: ReadonlyMap<string, SpanView>;
  readonly spanIndexById: ReadonlyMap<string, number>;
  readonly connectionViews: readonly ConnectionView[];
  readonly connectionViewByKey: ReadonlyMap<string, ConnectionView>;
  readonly connectionsBySourceSpanId: ReadonlyMap<
    string,
    readonly ConnectionView[]
  >;
  readonly connectionsByTargetSpanId: ReadonlyMap<
    string,
    readonly ConnectionView[]
  >;
  readonly connectionsByEndpoints: ReadonlyMap<
    string,
    readonly ConnectionView[]
  >;
  readonly incomingBySpanId: ReadonlyMap<string, ConnectionView>;
  readonly outgoingBySpanId: ReadonlyMap<string, ConnectionView>;
  readonly noteViewsByVoice: Readonly<Record<VoiceId, readonly NoteView[]>>;
  readonly noteViewsByRole: ReadonlyMap<NonChordToneRole, readonly NoteView[]>;
  readonly noteViewById: ReadonlyMap<string, NoteView>;
  readonly noteIndexById: ReadonlyMap<string, number>;
  readonly melodyTransitionsByVoice: ReadonlyMap<
    VoiceId,
    readonly MelodyTransition[]
  >;
  readonly sliceTransitionsByFromSliceIndex: ReadonlyMap<
    number,
    readonly SliceTransition[]
  >;
  readonly sliceTransitionsByToSliceIndex: ReadonlyMap<
    number,
    readonly SliceTransition[]
  >;
  sliceAt(tick: number): AnalysisSlice | undefined;
  slicesOverlapping(fromTick: number, toTick: number): readonly AnalysisSlice[];
  spanAt(tick: number): SpanView | undefined;
  cadenceAt(tick: number): CadenceView | undefined;
  notesStarting(
    source: readonly NoteView[],
    options: { readonly at?: number; readonly after?: number },
  ): readonly NoteView[];
  sliceTransitionsAt(
    fromSliceIndex?: number,
    toSliceIndex?: number,
  ): readonly SliceTransition[];
}

export function createHarmonyRuleIndexes(
  analysis: HarmonyAnalysis,
): HarmonyRuleIndexes {
  const spanIndex = buildSpanViewIndex(analysis);
  const { spanViews, spanViewById, spanIndexById } = spanIndex;
  const cadenceIndex = buildCadenceViewIndex(analysis, spanIndex);

  const connectionsBySource = new Map<string, ConnectionView[]>();
  const connectionsByTarget = new Map<string, ConnectionView[]>();
  const connectionsByEndpoints = new Map<string, ConnectionView[]>();
  const incomingBySpanId = new Map<string, ConnectionView>();
  const outgoingBySpanId = new Map<string, ConnectionView>();
  const connectionViews = analysis.connections.flatMap((connection) => {
    const source = spanViewById.get(connection.previousSpanId);
    const target = spanViewById.get(connection.currentSpanId);
    if (!source || !target) return [];
    const view: ConnectionView = Object.freeze({
      connection,
      source,
      target,
      sourceBoundary: source.lastSlice,
      targetBoundary: target.firstSlice,
    });
    const endpointKey = `${source.span.id}\u0000${target.span.id}`;
    const sourceGroup = connectionsBySource.get(source.span.id) ?? [];
    const targetGroup = connectionsByTarget.get(target.span.id) ?? [];
    const endpointGroup = connectionsByEndpoints.get(endpointKey) ?? [];
    sourceGroup.push(view);
    targetGroup.push(view);
    endpointGroup.push(view);
    connectionsBySource.set(source.span.id, sourceGroup);
    connectionsByTarget.set(target.span.id, targetGroup);
    connectionsByEndpoints.set(endpointKey, endpointGroup);
    outgoingBySpanId.set(source.span.id, view);
    incomingBySpanId.set(target.span.id, view);
    return [view];
  });
  const connectionViewByKey = new Map(
    connectionViews.map((view) => [view.connection.connectionKey, view]),
  );

  const noteViewsByRole = new Map<NonChordToneRole, NoteView[]>();
  const noteViewById = new Map<string, NoteView>();
  const noteIndexById = new Map<string, number>();
  const noteViewsByVoice = Object.fromEntries(
    VOICE_ORDER.map((voiceId) => {
      const views = analysis.notesByVoice[voiceId].map((note, index) => {
        const view: NoteView = Object.freeze({ voiceId, note });
        noteViewById.set(note.id, view);
        noteIndexById.set(note.id, index);
        if (note.nonChordToneRole) {
          const roleGroup = noteViewsByRole.get(note.nonChordToneRole) ?? [];
          roleGroup.push(view);
          noteViewsByRole.set(note.nonChordToneRole, roleGroup);
        }
        return view;
      });
      return [voiceId, Object.freeze(views)] as const;
    }),
  ) as Readonly<Record<VoiceId, readonly NoteView[]>>;

  const melodyTransitionsByVoice = new Map<VoiceId, MelodyTransition[]>();
  for (const transition of analysis.melodyTransitions) {
    const group = melodyTransitionsByVoice.get(transition.voiceId) ?? [];
    group.push(transition);
    melodyTransitionsByVoice.set(transition.voiceId, group);
  }

  const sliceTransitionsByFromSliceIndex = new Map<number, SliceTransition[]>();
  const sliceTransitionsByToSliceIndex = new Map<number, SliceTransition[]>();
  for (const transition of analysis.sliceTransitions) {
    const fromGroup =
      sliceTransitionsByFromSliceIndex.get(transition.previousIndex) ?? [];
    const toGroup =
      sliceTransitionsByToSliceIndex.get(transition.currentIndex) ?? [];
    fromGroup.push(transition);
    toGroup.push(transition);
    sliceTransitionsByFromSliceIndex.set(transition.previousIndex, fromGroup);
    sliceTransitionsByToSliceIndex.set(transition.currentIndex, toGroup);
  }

  return Object.freeze({
    ...cadenceIndex,
    spanViews,
    spanViewById,
    spanIndexById,
    connectionViews: Object.freeze(connectionViews),
    connectionViewByKey,
    connectionsBySourceSpanId: freezeMapValues(connectionsBySource),
    connectionsByTargetSpanId: freezeMapValues(connectionsByTarget),
    connectionsByEndpoints: freezeMapValues(connectionsByEndpoints),
    incomingBySpanId,
    outgoingBySpanId,
    noteViewsByVoice,
    noteViewsByRole: freezeMapValues(noteViewsByRole),
    noteViewById,
    noteIndexById,
    melodyTransitionsByVoice: freezeMapValues(melodyTransitionsByVoice),
    sliceTransitionsByFromSliceIndex: freezeMapValues(
      sliceTransitionsByFromSliceIndex,
    ),
    sliceTransitionsByToSliceIndex: freezeMapValues(
      sliceTransitionsByToSliceIndex,
    ),
    sliceAt: (tick: number) => sliceAtTick(analysis.slices, tick),
    slicesOverlapping(fromTick: number, toTick: number) {
      if (
        !Number.isFinite(fromTick) ||
        !Number.isFinite(toTick) ||
        toTick <= fromTick
      )
        return [];
      const start = firstIndex(
        analysis.slices,
        (slice) => slice.endTick > fromTick,
      );
      const end = firstIndex(analysis.slices, (slice) => slice.tick >= toTick);
      return analysis.slices.slice(start, end);
    },
    spanAt: (tick: number) => spanAtTick(spanViews, tick),
    notesStarting(
      source: readonly NoteView[],
      options: { readonly at?: number; readonly after?: number },
    ) {
      if (options.at !== undefined) {
        if (options.after !== undefined && options.at <= options.after)
          return [];
        const start = firstIndex(
          source,
          ({ note }) => note.startTick >= options.at!,
        );
        const end = firstIndex(
          source,
          ({ note }) => note.startTick > options.at!,
        );
        return source.slice(start, end);
      }
      if (options.after !== undefined) {
        const start = firstIndex(
          source,
          ({ note }) => note.startTick > options.after!,
        );
        return source.slice(start);
      }
      return source;
    },
    sliceTransitionsAt(fromSliceIndex?: number, toSliceIndex?: number) {
      if (fromSliceIndex !== undefined && toSliceIndex !== undefined)
        return (
          sliceTransitionsByFromSliceIndex
            .get(fromSliceIndex)
            ?.filter(
              (transition) => transition.currentIndex === toSliceIndex,
            ) ?? []
        );
      if (fromSliceIndex !== undefined)
        return sliceTransitionsByFromSliceIndex.get(fromSliceIndex) ?? [];
      if (toSliceIndex !== undefined)
        return sliceTransitionsByToSliceIndex.get(toSliceIndex) ?? [];
      return analysis.sliceTransitions;
    },
  });
}
