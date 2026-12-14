import { SATB_PPQ } from "../../model/constants";
import { voiceTracks, type SatbSession } from "../../model/session";
import type { PhraseAnalysisInput } from "./types";

/**
 * 会话 → 乐句分析输入。
 * 移植的乐句代码按源项目的结构型输入编写，这里做唯一一处适配，
 * 避免把 `SatbSession` 的字段差异扩散到整套算法里。
 */
export function phraseInputOf(session: SatbSession): PhraseAnalysisInput {
  return {
    lengthTicks: session.lengthTicks,
    ppq: SATB_PPQ,
    meterEvents: session.meterEvents,
    keyEvents: session.keyEvents,
    structure: { phraseBoundaries: session.phraseBoundaries },
    satbTracks: voiceTracks(session).map((track) => ({
      id: track.voice,
      notes: track.notes,
    })),
    chordRegions: session.chordTrack.regions,
    chordTrack: {
      regions: session.chordTrack.regions,
      cadenceAnnotations: session.chordTrack.cadenceAnnotations,
    },
  };
}
