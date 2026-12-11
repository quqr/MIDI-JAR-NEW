export * from "./entries";

import { RULE_CATALOG } from "./entries";
import type { RuleCatalogEntry, RuleGroup } from "../types";

export const CATALOG_SIZE = RULE_CATALOG.length;

export const PORTED_RULE_COUNT = RULE_CATALOG.filter(
  (entry) => entry.status === "ported",
).length;

export function groupCatalog(): Array<{
  group: RuleGroup;
  entries: RuleCatalogEntry[];
}> {
  const order: RuleGroup[] = [];
  const buckets = new Map<RuleGroup, RuleCatalogEntry[]>();
  for (const entry of RULE_CATALOG) {
    if (!buckets.has(entry.group)) {
      buckets.set(entry.group, []);
      order.push(entry.group);
    }
    buckets.get(entry.group)!.push(entry);
  }
  return order.map((group) => ({ group, entries: buckets.get(group)! }));
}

/** 目录号/规则 id/本地化名称的宽松匹配，供设置面板检索。 */
export function matchesCatalogQuery(
  entry: RuleCatalogEntry,
  query: string,
  name: string,
) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return (
    entry.catalogNumber.toLowerCase().includes(needle) ||
    entry.id.toLowerCase().includes(needle) ||
    name.toLowerCase().includes(needle)
  );
}
