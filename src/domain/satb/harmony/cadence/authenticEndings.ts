/**
 * 真实终止（authentic）的收束证据集合。
 * 来源：SATB-Master `harmony/cadence/authenticEndings.ts`（882 行，已按语义拆分）。
 *
 * 拆分目的仅是守住「单文件 ≤500 行」：本文件为统一入口，导入路径与源工程一致。
 * - `cadentialVoicing`：实写音位前提与结构落点；
 * - `detachedEndings`：顿奏 / 稀疏 / 八度收束；
 * - `closingDecoration`：收束主音内部的弱位装饰；
 * - `tonicArrival`：主低音先到与三声部延留；
 * - `detachedEndings` + `dominantGap`：属七到主之间的空隙桥接；
 * - `closingTonic`：收束主音踏板与下属重配。
 */

export * from "./cadentialVoicing";
export * from "./detachedEndings";
export * from "./closingDecoration";
export * from "./tonicArrival";
export * from "./dominantGap";
export * from "./closingTonic";
