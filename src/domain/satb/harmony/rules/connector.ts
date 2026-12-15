/**
 * 连接评估与目标链的统一入口。
 * 来源：SATB-Master `harmony/rules/connector.ts`（356 行，已按职责拆分）。
 *
 * - `connections`：区段间关系判定、连接评估与目标匹配；
 * - `targetChains`：副属 / 重属目标沿链展开。
 * 拆分仅为守住「单文件 ≤500 行」，导入路径与源工程一致。
 */

export * from "./connections";
export * from "./targetChains";
