/**
 * 小节序列与编辑网格（行 × 列单元格矩阵）的互转。
 *
 * 网格约定与源格式编辑器一致：每小节固定 4 个拍格（每格一拍），
 * 每行默认排 perLine（4）个小节，故每行 16 列。
 */
import type { ChordUnit, Measure, MeasureMark, TimeSignature } from "./types";

export const BEATS_PER_MEASURE = 4;

export interface GridChordRef {
  measureIndex: number;
  unitIndex: number;
  unit: ChordUnit;
}

export interface GridMarkEntry {
  measureIndex: number;
  mark: MeasureMark;
}

export interface GridCell {
  /** 仅位于该小节首格：小节级线段信息。 */
  bar?: {
    measureIndex: number;
    openBar?: Measure["openBar"];
    closeBar?: Measure["closeBar"];
    ending?: Measure["ending"];
  };
  /** 仅位于该小节首格：显式拍号。 */
  timeSignature?: { measureIndex: number; value: TimeSignature };
  marks: GridMarkEntry[];
  chords: GridChordRef[];
}

export type CellGrid = GridCell[][];

function emptyCell(): GridCell {
  return { marks: [], chords: [] };
}

function cellIsEmpty(cell: GridCell): boolean {
  return (
    !cell.bar &&
    !cell.timeSignature &&
    cell.marks.length === 0 &&
    cell.chords.length === 0
  );
}

export function measuresToGrid(measures: Measure[], perLine = 4): CellGrid {
  const rowCount = Math.ceil(measures.length / perLine);
  const rows: CellGrid = [];
  for (let r = 0; r < rowCount; r++) {
    rows.push(Array.from({ length: perLine * BEATS_PER_MEASURE }, emptyCell));
  }

  measures.forEach((measure, measureIndex) => {
    const row = rows[Math.floor(measureIndex / perLine)];
    const base = (measureIndex % perLine) * BEATS_PER_MEASURE;
    const head = row[base];
    head.bar = {
      measureIndex,
      openBar: measure.openBar,
      closeBar: measure.closeBar,
      ending: measure.ending,
    };
    if (measure.timeSignature) {
      head.timeSignature = { measureIndex, value: measure.timeSignature };
    }
    for (const mark of measure.marks) {
      head.marks.push({ measureIndex, mark: { ...mark } });
    }
    let beat = 0;
    measure.units.forEach((unit, unitIndex) => {
      const offset = Math.min(BEATS_PER_MEASURE - 1, Math.floor(beat));
      row[base + offset].chords.push({
        measureIndex,
        unitIndex,
        unit: { ...unit },
      });
      beat += unit.beats ?? 1;
    });
  });

  return rows;
}

export function gridToMeasures(grid: CellGrid): Measure[] {
  const measures: Measure[] = [];
  const perLine = grid.length > 0 ? grid[0].length / BEATS_PER_MEASURE : 4;

  for (const row of grid) {
    for (let slot = 0; slot < perLine; slot++) {
      const cells = row.slice(
        slot * BEATS_PER_MEASURE,
        (slot + 1) * BEATS_PER_MEASURE,
      );
      if (cells.every(cellIsEmpty)) continue;

      const head = cells[0];
      const measure: Measure = {
        units: cells.flatMap((cell) =>
          cell.chords.map((ref) => ({ ...ref.unit })),
        ),
        marks: cells.flatMap((cell) =>
          cell.marks.map((entry) => ({ ...entry.mark })),
        ),
      };
      if (head.bar?.openBar) measure.openBar = head.bar.openBar;
      if (head.bar?.closeBar) measure.closeBar = head.bar.closeBar;
      if (head.bar?.ending) measure.ending = head.bar.ending;
      const time = cells.find((cell) => cell.timeSignature)?.timeSignature;
      if (time) measure.timeSignature = time.value;
      measures.push(measure);
    }
  }
  return measures;
}
