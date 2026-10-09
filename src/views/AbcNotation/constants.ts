/** ABC 导入/导出的扩展名过滤串（交给 useFilePicker 推导对话框过滤器） */
export const ACCEPT_ABC = ".abc,.txt";

/** 输入上限，防止误贴超大文件把渲染与导出拖死 */
export const MAX_ABC_LENGTH = 200_000;

/** 预览重渲染防抖毫秒 */
export const RENDER_DEBOUNCE_MS = 300;

/**
 * 初始示例曲（Am 小调单声部，覆盖三小节时值 / 三和弦 / 降号三类常见写法）。
 * 和弦写法是并列字母（`DFA`），ABC 没有 `Dm` 这种简写——小写字母只对a-g 有效。
 */
export const DEFAULT_ABC = `X:1
T:Example Tune
M:4/4
L:1/4
K:Am
C D E F | A2 G E2 | C E2 G2 | A4 z2 E2 |
DFA | G B2 c2 | A6 z6 |
`;
