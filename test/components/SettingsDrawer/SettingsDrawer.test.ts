import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import SettingsDrawer from "@/components/SettingsDrawer/SettingsDrawer.vue";
import i18n from "@/locales/i18n";

let wrapper: VueWrapper | null = null;

beforeEach(() => {
  document.body.innerHTML = "";
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  document.body.innerHTML = "";
});

describe("SettingsDrawer 关闭路径", () => {
  it("展开时抽屉挂载到 body，且头部有关闭按钮", () => {
    wrapper = mount(SettingsDrawer, {
      props: { modelValue: true, title: "设置" },
      global: { plugins: [i18n] },
    });
    const dialog = document.body.querySelector('div[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog!.querySelector("button")).not.toBeNull();
  });

  it("点击关闭按钮 emit update:modelValue(false)", async () => {
    wrapper = mount(SettingsDrawer, {
      props: { modelValue: true, title: "设置" },
      global: { plugins: [i18n] },
    });
    const closeBtn = document.body.querySelector(
      'div[role="dialog"] button',
    ) as HTMLButtonElement;
    closeBtn.click();
    await nextTick();
    expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
  });

  it("按 Esc emit update:modelValue(false)", async () => {
    wrapper = mount(SettingsDrawer, {
      props: { modelValue: true, title: "设置" },
      global: { plugins: [i18n] },
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    await nextTick();
    expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
  });

  it("焦点在输入框内时 Esc 不关闭", async () => {
    wrapper = mount(SettingsDrawer, {
      props: { modelValue: true, title: "设置" },
      global: { plugins: [i18n] },
      slots: {
        default: {
          template: '<input data-testid="drawer-input" />',
        },
      },
    });
    const input = document.body.querySelector(
      "[data-testid=drawer-input]",
    ) as HTMLInputElement;
    input.focus();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await nextTick();
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });
});
