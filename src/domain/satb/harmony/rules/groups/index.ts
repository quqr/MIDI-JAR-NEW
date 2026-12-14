import { defineRuleCollection } from "../defineRule";
import { MELODY_RULES } from "./melody";
import { VOICE_RULES } from "./voice";

/**
 * 内置规则集合。
 * 来源：SATB-Master `rules/groups/index.ts`。
 *
 * M3 按组接入：A 组（声部与织体）、B 组（旋律，缺 B.3/B.4）已完成，
 * 其余组随移植逐条加入。集合层面会查重规则 ID、目录号、配置项与
 * 未声明的例外语境，所以新增组时拼错目录号会立刻抛错。
 */
export const BUILTIN_HARMONY_RULES = defineRuleCollection([
  ...VOICE_RULES,
  ...MELODY_RULES,
]);

export { MELODY_RULES, VOICE_RULES };
