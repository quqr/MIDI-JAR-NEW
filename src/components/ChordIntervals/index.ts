export { default as ChordIntervals } from "./ChordIntervals.vue";
export {
  INTERVALS,
  BASE_LABELS,
  getPlayedIntervals,
  isIncludedAs,
} from "./utils";
import type { IntervalMarkState } from "./utils";
export type { IntervalMarkState };
export interface ChordIntervalsProps {
  className?: string;
  intervals?: string[];
  targets?: string[];
  pitchClasses?: string[];
  tonic?: string | null;
  quizMode?: boolean;
  targetsTone?: "info" | "warning";
  states?: ReadonlyArray<IntervalMarkState | null> | null;
  activeTone?: "info" | "primary";
}
