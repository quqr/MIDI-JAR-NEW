import { NOTE_NAMES } from "@/helpers";
import type { DrillKind, QuizDifficulty } from "@/types";
import { ALL_CATALOG_TYPES } from "./catalog";
import { getDifficultyTypes } from "./difficulties";
import {
  createShuffleBag,
  drawFromBag,
  type Adjacency,
  type ShuffleBag,
} from "./shuffle";

const DRILLS: readonly DrillKind[] = ["notes", "omit", "avoid"];
const OMIT_VARIANTS: readonly ("omit" | "keep")[] = ["omit", "keep"];

export interface PickerState {
  drills: ShuffleBag<DrillKind>;
  notes: ShuffleBag<PickedDrillSpec>;
  omit: ShuffleBag<PickedDrillSpec>;
  avoid: ShuffleBag<PickedDrillSpec>;
}

export function createPickerState(): PickerState {
  const adjacency: Adjacency = { lastType: null };
  return {
    drills: createShuffleBag<DrillKind>(),
    notes: createShuffleBag<PickedDrillSpec>(adjacency),
    omit: createShuffleBag<PickedDrillSpec>(adjacency),
    avoid: createShuffleBag<PickedDrillSpec>(adjacency),
  };
}

export interface PickOptions {
  mode: "mixed" | "notes" | "omit" | "avoid";
  difficulty: QuizDifficulty;
  /** 覆盖类型池（毕业自测传 "all"） */
  poolDifficulty?: QuizDifficulty | "all";
  state: PickerState;
  /** 强制题型（毕业自测） */
  forceDrill?: DrillKind;
  rng?: () => number;
}

export interface PickedDrillSpec {
  drill: DrillKind;
  root: string;
  chordType: string;
  variant?: "omit" | "keep";
}

function typesFor(poolDifficulty: QuizDifficulty | "all"): readonly string[] {
  return poolDifficulty === "all"
    ? ALL_CATALOG_TYPES
    : getDifficultyTypes("construction", poolDifficulty);
}

function candidatesFor(
  drill: DrillKind,
  types: readonly string[],
): PickedDrillSpec[] {
  if (drill === "omit") {
    return types.flatMap((chordType) =>
      OMIT_VARIANTS.flatMap((variant) =>
        NOTE_NAMES.map((root) => ({ drill, root, chordType, variant })),
      ),
    );
  }
  return types.flatMap((chordType) =>
    NOTE_NAMES.map((root) => ({ drill, root, chordType })),
  );
}

/**
 * 均匀洗牌发牌：题型与候选各自洗牌后依次发完，发完再重新洗一袋。
 * 唯一约束是相邻两题不同和弦类型（只换根音也视为相似）。
 */
export function pickDrillSpec(options: PickOptions): PickedDrillSpec | null {
  const {
    mode,
    difficulty,
    poolDifficulty,
    state,
    forceDrill,
    rng = Math.random,
  } = options;
  const types = typesFor(poolDifficulty ?? difficulty);
  if (!types.length) return null;

  const drill =
    forceDrill ??
    (mode === "mixed"
      ? drawFromBag(state.drills, DRILLS, rng, (d) => d)
      : mode);
  if (!drill) return null;

  const bag = state[drill];
  const candidates = candidatesFor(drill, types);
  return drawFromBag(bag, candidates, rng, (spec) => spec.chordType);
}
