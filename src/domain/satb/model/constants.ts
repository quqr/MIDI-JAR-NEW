/** 会话数据契约的固定常量。 */

/** 每四分音符的 tick 数。写入会话之外，避免被工程数据改坏。 */
export const SATB_PPQ = 960;

/** 当前 `SatbSession` 结构版本。与产品版本、规则目录版本互相独立。 */
export const SATB_SESSION_SCHEMA = 2;

export const METER_DENOMINATORS = [2, 4, 8, 16] as const;
export type MeterDenominator = (typeof METER_DENOMINATORS)[number];

/** 单条声部轨的上限时长（16 小节 4/4），用于防御异常导入。 */
export const MAX_SESSION_TICKS = SATB_PPQ * 4 * 1024;
