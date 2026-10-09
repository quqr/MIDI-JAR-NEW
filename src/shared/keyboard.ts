/**
 * 判断键盘事件目标是否为文本输入类元素（快捷键守卫用）。
 *
 * 全项目此前有三种写法（Metronome/ScoreViewport/WaterfallCanvas），
 * 已统一到此：INPUT / TEXTAREA / SELECT / contentEditable 均视为文本入口。
 * 另需注意：BUTTON 等可激活元素上按 Space/Enter 会先触发本守卫之外
 * 的浏览器默认 click 行为，快捷键处理器还应自行排除 BUTTON。
 */
export function isTextEntryTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    el.isContentEditable
  );
}

/** 元素是否为可激活控件（按下 Space/Enter 会触发浏览器默认 click）。 */
export function isActivatableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return (
    tag === "BUTTON" ||
    tag === "A" ||
    tag === "SUMMARY" ||
    el.getAttribute("role") === "button" ||
    el.getAttribute("role") === "tab" ||
    el.getAttribute("role") === "option"
  );
}
