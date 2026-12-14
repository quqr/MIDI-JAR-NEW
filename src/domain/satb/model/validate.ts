import { CADENCE_KINDS } from "./cadence";
import { METER_DENOMINATORS, SATB_SESSION_SCHEMA } from "./constants";
import { VOICE_ORDER } from "./ids";
import { toMidi } from "./pitch";
import type { SatbSession, Track } from "./session";

/** 会话结构校验。用于导入、快照恢复与调试面板，不参与编辑命令。 */

export interface SessionIssue {
  /** 出问题的字段路径，例如 `tracks.alto.notes[3].startTick`。 */
  path: string;
  messageKey: string;
}

const MSG = {
  schema: "satb.validate.schema",
  ticks: "satb.validate.lengthTicks",
  order: "satb.validate.eventOrder",
  anchor: "satb.validate.eventAnchor",
  meter: "satb.validate.meter",
  tempo: "satb.validate.tempo",
  voices: "satb.validate.voices",
  note: "satb.validate.note",
  noteRange: "satb.validate.noteRange",
  noteOverlap: "satb.validate.noteOverlap",
  chord: "satb.validate.chord",
  cadence: "satb.validate.cadence",
  range: "satb.validate.range",
  loop: "satb.validate.loop",
} as const;

function isSorted(events: readonly { tick: number }[]) {
  return events.every(
    (event, index) => index === 0 || events[index - 1].tick <= event.tick,
  );
}

function checkNotes(track: Track, lengthTicks: number, issues: SessionIssue[]) {
  const seen = new Set<string>();
  const ordered = [...track.notes].sort((a, b) => a.startTick - b.startTick);
  ordered.forEach((note, index) => {
    const path = `tracks.${track.id}.notes[${index}]`;
    if (seen.has(note.id))
      issues.push({ path: `${path}.id`, messageKey: MSG.note });
    seen.add(note.id);
    const midi = toMidi(note.pitch);
    if (
      !Number.isInteger(note.startTick) ||
      !Number.isInteger(note.durationTicks) ||
      note.durationTicks <= 0 ||
      !Number.isInteger(note.velocity) ||
      note.velocity < 1 ||
      note.velocity > 127 ||
      !Number.isInteger(midi) ||
      midi < 0 ||
      midi > 127
    ) {
      issues.push({ path, messageKey: MSG.note });
      return;
    }
    if (note.startTick + note.durationTicks > lengthTicks)
      issues.push({ path, messageKey: MSG.noteRange });
    if (
      index > 0 &&
      ordered[index - 1].startTick + ordered[index - 1].durationTicks >
        note.startTick &&
      track.monophonic
    ) {
      issues.push({ path, messageKey: MSG.noteOverlap });
    }
  });
}

export function validateSession(session: SatbSession): SessionIssue[] {
  const issues: SessionIssue[] = [];
  if (!session || typeof session !== "object") {
    return [{ path: "root", messageKey: MSG.schema }];
  }
  if (session.schema !== SATB_SESSION_SCHEMA)
    issues.push({ path: "schema", messageKey: MSG.schema });
  if (!Number.isInteger(session.lengthTicks) || session.lengthTicks <= 0)
    issues.push({ path: "lengthTicks", messageKey: MSG.ticks });

  const tempoEvents = Array.isArray(session.tempoEvents)
    ? session.tempoEvents
    : [];
  const meterEvents = Array.isArray(session.meterEvents)
    ? session.meterEvents
    : [];
  const keyEvents = Array.isArray(session.keyEvents) ? session.keyEvents : [];
  const tracks = Array.isArray(session.tracks) ? session.tracks : [];

  for (const [name, events] of [
    ["tempoEvents", tempoEvents],
    ["meterEvents", meterEvents],
    ["keyEvents", keyEvents],
  ] as const) {
    if (events.length === 0 || events[0].tick !== 0)
      issues.push({ path: name, messageKey: MSG.anchor });
    if (!isSorted(events)) issues.push({ path: name, messageKey: MSG.order });
  }

  for (const event of meterEvents) {
    if (
      !Number.isInteger(event.numerator) ||
      event.numerator < 1 ||
      !(METER_DENOMINATORS as readonly number[]).includes(event.denominator)
    ) {
      issues.push({ path: "meterEvents", messageKey: MSG.meter });
    }
  }
  for (const event of tempoEvents) {
    if (!Number.isFinite(event.bpm) || event.bpm < 20 || event.bpm > 400)
      issues.push({ path: "tempoEvents", messageKey: MSG.tempo });
  }

  const voiceIds = tracks
    .filter((track) => track.kind === "voice")
    .map((track) => track.voice);
  const uniqueVoices = new Set(voiceIds);
  if (
    voiceIds.length !== VOICE_ORDER.length ||
    uniqueVoices.size !== VOICE_ORDER.length ||
    !VOICE_ORDER.every((voice) => uniqueVoices.has(voice))
  ) {
    issues.push({ path: "tracks", messageKey: MSG.voices });
  }

  for (const track of tracks) {
    checkNotes(track, session.lengthTicks, issues);
  }

  const chordTrack = session.chordTrack;
  if (!chordTrack || !Array.isArray(chordTrack.regions)) {
    issues.push({ path: "chordTrack", messageKey: MSG.chord });
  }
  const orderedRegions = [...(chordTrack?.regions ?? [])].sort(
    (a, b) => a.startTick - b.startTick,
  );
  orderedRegions.forEach((region, index) => {
    const path = `chordTrack.regions[${index}]`;
    if (
      !Number.isInteger(region.startTick) ||
      !Number.isInteger(region.durationTicks) ||
      region.durationTicks <= 0 ||
      region.startTick + region.durationTicks > session.lengthTicks
    ) {
      issues.push({ path, messageKey: MSG.chord });
      return;
    }
    if (
      index > 0 &&
      orderedRegions[index - 1].startTick +
        orderedRegions[index - 1].durationTicks >
        region.startTick
    ) {
      issues.push({ path, messageKey: MSG.chord });
    }
  });

  const annotations = chordTrack?.cadenceAnnotations;
  if (!Array.isArray(annotations)) {
    issues.push({
      path: "chordTrack.cadenceAnnotations",
      messageKey: MSG.chord,
    });
  }
  (Array.isArray(annotations) ? annotations : []).forEach(
    (annotation, index) => {
      const path = `chordTrack.cadenceAnnotations[${index}]`;
      if (
        !Number.isInteger(annotation.fromTick) ||
        !Number.isInteger(annotation.toTick) ||
        annotation.toTick <= annotation.fromTick ||
        annotation.fromTick < 0 ||
        annotation.toTick > session.lengthTicks ||
        !CADENCE_KINDS.includes(annotation.kind)
      ) {
        issues.push({ path, messageKey: MSG.cadence });
      }
    },
  );

  for (const range of Array.isArray(session.editableRanges)
    ? session.editableRanges
    : []) {
    if (
      range.toTick <= range.fromTick ||
      range.fromTick < 0 ||
      range.toTick > session.lengthTicks ||
      range.voiceIds.length === 0
    ) {
      issues.push({
        path: `editableRanges.${range.id}`,
        messageKey: MSG.range,
      });
    }
  }

  const loop = session.loop;
  if (
    !loop ||
    loop.endTick <= loop.startTick ||
    loop.startTick < 0 ||
    loop.endTick > session.lengthTicks
  ) {
    issues.push({ path: "loop", messageKey: MSG.loop });
  }

  return issues;
}

export function isValidSession(session: SatbSession): boolean {
  return validateSession(session).length === 0;
}
