/** ABC 源码相关的纯函数。刻意零 abcjs 依赖，便于完整单测。 */

/**
 * 规整外部导入的 ABC 文本：去 UTF-8 BOM、统一换行为 LF、去尾随空行。
 * abcjs 的行号在 CR 残留时会偏，故导入时必须先过这一层。
 */
export function normalizeSource(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\n+$/, "");
}

/**
 * 是否含 ABC 曲头（`X:` 字段）。abcjs 缺 X: 时仍会渲染，但本页面要求显式曲头。
 * 同行分隔符只认空格/制表符——用 `\s*` 会吃掉换行，把下一行的 `K:` 误当曲号。
 */
export function isLikelyTune(source: string): boolean {
  return /^X:[^\S\n]*\S+/m.test(source);
}

/**
 * 统计源文本里的曲数（`X:` 字段个数）。
 * abcjs 的 parseOnly / getMidiFile 只处理第一首，UI 需据此提示用户。
 */
export function countTunes(source: string): number {
  return (source.match(/^X:[^\S\n]*\S+/gm) ?? []).length;
}

/** abcjs 的警告消息含富文本标签，展示前必须剥掉（禁止 v-html）。 */
export function stripHtmlTags(message: string): string {
  return message.replace(/<[^>]*>/g, "").trim();
}
