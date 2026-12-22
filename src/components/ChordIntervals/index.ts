export { default as ChordIntervals } from "./ChordIntervals.vue";
export {
  INTERVALS,
  BASE_LABELS,
  getPlayedIntervals,
  isIncludedAs,
} from "./utils";
export interface ChordIntervalsProps {
  className?: string;
  intervals?: string[];
  targets?: string[];
  pitchClasses?: string[];
  tonic?: string | null;
  quizMode?: boolean;
  targetsTone?: "info" | "warning";
}
