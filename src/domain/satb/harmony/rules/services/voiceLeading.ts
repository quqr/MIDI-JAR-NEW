import type { SliceTransition } from "../../analysis/types";
import {
  voicePairTransitionFacts,
  type VoicePairTransitionFact,
} from "../sharedFacts";

/**
 * 声部进行服务：切片转换上的六对声部关系。
 * 来源：SATB-Master `harmony/rules/services/voiceLeading.ts`（逐行对照）。
 */
export interface VoiceLeadingService {
  voicePairs(transition: SliceTransition): readonly VoicePairTransitionFact[];
}

export function createVoiceLeadingService(): VoiceLeadingService {
  return Object.freeze({
    voicePairs: voicePairTransitionFacts,
  });
}
