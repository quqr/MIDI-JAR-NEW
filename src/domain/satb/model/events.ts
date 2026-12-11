import type { MeterDenominator } from "./constants";
import type { KeyMode, SpelledPitchClass } from "./pitch";

/** 时间轴事件。来源：SATB-Master `src/domain/project/types.ts`。 */

export interface TempoEvent {
  id: string;
  tick: number;
  bpm: number;
}

export interface MeterEvent {
  id: string;
  tick: number;
  numerator: number;
  denominator: MeterDenominator;
  /** 可选的拍组划分，例如 5/8 的 [2, 3] 或 7/8 的 [2, 2, 3]。 */
  beatGrouping?: readonly number[];
}

export interface KeyEvent {
  id: string;
  tick: number;
  tonic: SpelledPitchClass;
  mode: KeyMode;
}

export type MeterDisplay = Pick<MeterEvent, "numerator" | "denominator">;
