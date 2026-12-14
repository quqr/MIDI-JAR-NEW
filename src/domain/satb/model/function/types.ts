import type {
  ChordDraft,
  ChordQuality,
  FunctionalDesignation,
  FunctionalTarget,
} from "../chord/types";
import type { KeyMode } from "../pitch";

/** 功能定义的类型面。来源：SATB-Master `src/domain/functionalHarmonyCatalog.ts`。 */

export type FunctionalScope = "A" | "B" | "C";
export type FunctionalChordForm = "triad" | "seventh" | "ninth";

export type FunctionalBaseId =
  | "T"
  | "t"
  | "S"
  | "s"
  | "D"
  | "d"
  | "SII"
  | "DTIII"
  | "dtIII"
  | "TSVI"
  | "DVII"
  | "dVII"
  | "K46"
  | "DD"
  | "DDVII"
  | "N6"
  | "It+6"
  | "Fr+6"
  | "Ger+6"
  | "DD++43";

export interface FunctionalBaseDefinition {
  id: FunctionalBaseId;
  label: string;
  title: string;
  scope: FunctionalScope;
  formScopes?: Partial<Record<FunctionalChordForm, FunctionalScope>>;
  degree: ChordDraft["degree"];
  degreeAlteration: ChordDraft["degreeAlteration"];
  minorDegreeAlteration?: ChordDraft["degreeAlteration"];
  forms: readonly FunctionalChordForm[];
  fixedInversion?: ChordDraft["inversion"];
  designation: FunctionalDesignation;
  quality(mode: KeyMode, form: FunctionalChordForm): ChordQuality;
  augmentedSixthVariant?: ChordDraft["augmentedSixthVariant"];
  fixedTarget?: FunctionalTarget;
}
