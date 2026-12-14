/**
 * 属和声实写事实的统一入口。
 * 来源：SATB-Master `harmony/facts/dominantMotion.ts`（459 行，已按语义拆分）。
 *
 * 拆分是为了守住「单文件 ≤500 行」：调用方仍然只认 `facts/dominantMotion`，
 * 与源工程的 import 路径一致，后续移植规则组时无需改写引用。
 */

export * from "./dominantTones";
export * from "./dominantSeventhReading";
export * from "./dominantContext";
