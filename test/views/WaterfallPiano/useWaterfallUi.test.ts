import { describe, expect, it } from "vitest";
import { isImmersiveShortcut } from "@/views/WaterfallPiano/composables/useWaterfallUi";

function keyEvent(overrides: Partial<KeyboardEvent> = {}) {
  return {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    code: "",
    key: "",
    ...overrides,
  };
}

describe("Waterfall 沉浸模式快捷键", () => {
  it("Alt+I 进入/退出，Tab 不再劫持", () => {
    expect(
      isImmersiveShortcut(keyEvent({ altKey: true, code: "KeyI", key: "i" })),
    ).toBe(true);
    expect(isImmersiveShortcut(keyEvent({ code: "Tab", key: "Tab" }))).toBe(
      false,
    );
    expect(
      isImmersiveShortcut(keyEvent({ altKey: true, code: "Tab", key: "Tab" })),
    ).toBe(false);
  });

  it("Ctrl/Meta 组合不触发", () => {
    expect(
      isImmersiveShortcut(
        keyEvent({ altKey: true, ctrlKey: true, code: "KeyI", key: "i" }),
      ),
    ).toBe(false);
    expect(
      isImmersiveShortcut(
        keyEvent({ altKey: true, metaKey: true, code: "KeyI", key: "i" }),
      ),
    ).toBe(false);
  });
});
