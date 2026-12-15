import type { MeterDenominator } from "../model/constants";
import { isMeterDenominator } from "../model/session";
import type { KeyEvent, MeterEvent, TempoEvent } from "../model/events";
import type { KeyMode, SpelledPitchClass } from "../model/pitch";
import { createId } from "../model/ids";
import { cloneSession, touchSession, type SatbSession } from "../model/session";
import { editFailure, editSuccess, type EditResult } from "./result";

/**
 * 时间轴事件编辑（速度 / 拍号 / 调号 / 会话长度）。
 *
 * 说明：源项目把这几类操作放在应用控制器而非领域层，没有可直接对齐的实现。
 * 这里是目标原生实现，只保证模型不变量（tick 0 必有一条事件、事件有序、
 * 事件不越过会话长度），不引入源项目之外的推断逻辑。
 */

function compareTick(left: { tick: number }, right: { tick: number }) {
  return left.tick - right.tick;
}

function replaceOrInsert<T extends { id: string; tick: number }>(
  events: T[],
  tick: number,
  create: () => T,
): T[] {
  const index = events.findIndex((event) => event.tick === tick);
  const next = [...events];
  if (index >= 0) next[index] = create();
  else next.push(create());
  return next.sort(compareTick);
}

export function setTempo(
  session: SatbSession,
  tick: number,
  bpm: number,
): EditResult {
  if (!Number.isInteger(tick) || tick < 0 || tick >= session.lengthTicks)
    return editFailure(session, "out-of-range");
  if (!Number.isFinite(bpm) || bpm < 20 || bpm > 400)
    return editFailure(session, "invalid-params");
  const next = cloneSession(session);
  next.tempoEvents = replaceOrInsert<TempoEvent>(
    next.tempoEvents,
    tick,
    () => ({
      id: createId("tempo"),
      tick,
      bpm,
    }),
  );
  touchSession(next);
  return editSuccess(next);
}

export function setMeter(
  session: SatbSession,
  tick: number,
  numerator: number,
  denominator: MeterDenominator,
): EditResult {
  if (!Number.isInteger(tick) || tick < 0 || tick >= session.lengthTicks)
    return editFailure(session, "out-of-range");
  if (
    !Number.isInteger(numerator) ||
    numerator < 1 ||
    numerator > 32 ||
    !isMeterDenominator(denominator)
  ) {
    return editFailure(session, "invalid-params");
  }
  const next = cloneSession(session);
  next.meterEvents = replaceOrInsert<MeterEvent>(
    next.meterEvents,
    tick,
    () => ({
      id: createId("meter"),
      tick,
      numerator,
      denominator,
    }),
  );
  touchSession(next);
  return editSuccess(next);
}

export function setKey(
  session: SatbSession,
  tick: number,
  tonic: SpelledPitchClass,
  mode: KeyMode,
): EditResult {
  if (!Number.isInteger(tick) || tick < 0 || tick >= session.lengthTicks)
    return editFailure(session, "out-of-range");
  if (mode !== "major" && mode !== "minor")
    return editFailure(session, "invalid-params");
  const next = cloneSession(session);
  next.keyEvents = replaceOrInsert<KeyEvent>(next.keyEvents, tick, () => ({
    id: createId("key"),
    tick,
    tonic: { ...tonic },
    mode,
  }));
  touchSession(next);
  return editSuccess(next);
}

export function removeTimelineEvent(
  session: SatbSession,
  kind: "tempo" | "meter" | "key",
  eventId: string,
): EditResult {
  const list =
    kind === "tempo"
      ? session.tempoEvents
      : kind === "meter"
        ? session.meterEvents
        : session.keyEvents;
  const target = list.find((event) => event.id === eventId);
  if (!target) return editFailure(session, "not-found");
  // 起点必须保留事件，否则整条时间轴失去基准。
  if (target.tick === 0) return editFailure(session, "invalid-params");
  const next = cloneSession(session);
  if (kind === "tempo")
    next.tempoEvents = next.tempoEvents.filter((event) => event.id !== eventId);
  else if (kind === "meter")
    next.meterEvents = next.meterEvents.filter((event) => event.id !== eventId);
  else next.keyEvents = next.keyEvents.filter((event) => event.id !== eventId);
  touchSession(next);
  return editSuccess(next);
}

export function setSessionLength(
  session: SatbSession,
  lengthTicks: number,
): EditResult {
  if (!Number.isInteger(lengthTicks) || lengthTicks <= 0)
    return editFailure(session, "invalid-params");
  const overrun = session.tracks.some((track) =>
    track.notes.some(
      (note) =>
        note.startTick + note.durationTicks > lengthTicks ||
        note.startTick >= lengthTicks,
    ),
  );
  if (overrun) return editFailure(session, "out-of-range");
  const chordOverrun = session.chordTrack.regions.some(
    (region) => region.startTick + region.durationTicks > lengthTicks,
  );
  if (chordOverrun) return editFailure(session, "out-of-range");
  const next = cloneSession(session);
  next.lengthTicks = lengthTicks;
  next.loop = {
    ...next.loop,
    startTick: Math.min(next.loop.startTick, lengthTicks),
    endTick: Math.min(next.loop.endTick, lengthTicks),
  };
  touchSession(next);
  return editSuccess(next);
}

export function setLoop(
  session: SatbSession,
  loop: { enabled: boolean; startTick: number; endTick: number },
): EditResult {
  if (
    !Number.isInteger(loop.startTick) ||
    !Number.isInteger(loop.endTick) ||
    loop.startTick < 0 ||
    loop.endTick > session.lengthTicks ||
    loop.endTick <= loop.startTick
  ) {
    return editFailure(session, "invalid-params");
  }
  const next = cloneSession(session);
  next.loop = { ...loop };
  touchSession(next);
  return editSuccess(next);
}
