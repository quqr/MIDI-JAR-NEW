/** 从 abcjs 视觉模型抽出的音符（已换算为秒，播放/高亮/导出三处共用） */
export interface AbcNote {
  /** 0-127 */
  midi: number;
  /** 相对曲首的绝对起始秒 */
  startSec: number;
  durationSec: number;
  /** 0-1 */
  velocity: number;
}

/** 一次 ABC 解析的结果；失败时 notes 为空、warnings 承载原因 */
export interface AbcParseResult {
  notes: AbcNote[];
  /** 四分音符速度；解析失败时兜底 120 */
  bpm: number;
  /** 拍号分子，如 3（对应 3/4）；无则 4 */
  meterNum: number;
  /** 拍号分母，如 4（对应 3/4）；无则 4 */
  meterDen: number;
  /** abcjs 的解析警告（已剥HTML）；语法错误也落这里而非抛异常 */
  warnings: string[];
}
