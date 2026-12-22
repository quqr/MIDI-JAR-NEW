import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import i18n from "@/locales/i18n";
import BackupRestoreSection from "@/views/Settings/AdvancedDebug/sections/BackupRestoreSection.vue";
import { BACKUP_FORMAT, BACKUP_VERSION } from "@/helpers/backup";

const mocks = vi.hoisted(() => ({
  openFile: vi.fn(),
  saveFile: vi.fn(),
}));
vi.mock("@/composables/useFilePicker", () => ({
  useFilePicker: () => ({
    openFile: mocks.openFile,
    saveFile: mocks.saveFile,
  }),
}));

function encode(text: string): ArrayBuffer {
  return new TextEncoder().encode(text).buffer as ArrayBuffer;
}

function mountSection() {
  return mount(BackupRestoreSection, {
    props: { open: true },
    global: { plugins: [i18n] },
  });
}

beforeEach(() => {
  localStorage.clear();
  mocks.openFile.mockReset();
  mocks.saveFile.mockReset();
});
afterEach(() => {
  localStorage.clear();
});

describe("BackupRestoreSection", () => {
  it("导出调用文件保存并提示包含项数", async () => {
    localStorage.setItem("midi-jar-theme", JSON.stringify("dark"));
    mocks.saveFile.mockResolvedValue(undefined);
    const wrapper = mountSection();
    await wrapper.find('[data-testid="backup-export"]').trigger("click");
    await flushPromises();
    expect(mocks.saveFile).toHaveBeenCalledTimes(1);
    const [name, blob] = mocks.saveFile.mock.calls[0]!;
    expect(name).toMatch(/^midi-jar-backup-.*\.json$/);
    expect(blob).toBeInstanceOf(Blob);
    expect(wrapper.find('[data-testid="backup-status"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="backup-reload"]').exists()).toBe(true);
  });

  it("导入需预览确认后才覆盖，并报告结果", async () => {
    localStorage.setItem("midi-jar-theme", JSON.stringify("dark"));
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      appVersion: "2.0.0",
      exportedAt: "2026-12-22T00:00:00.000Z",
      data: { "midi-jar-theme": "light" },
    });
    mocks.openFile.mockResolvedValue({ name: "b.json", data: encode(text) });
    const wrapper = mountSection();
    await wrapper.find('[data-testid="backup-import"]').trigger("click");
    await flushPromises();
    // 仅预览，尚未写入
    expect(localStorage.getItem("midi-jar-theme")).toBe(JSON.stringify("dark"));
    expect(wrapper.find('[data-testid="backup-confirm-import"]').exists()).toBe(
      true,
    );
    await wrapper
      .find('[data-testid="backup-confirm-import"]')
      .trigger("click");
    await flushPromises();
    expect(localStorage.getItem("midi-jar-theme")).toBe(
      JSON.stringify("light"),
    );
    expect(wrapper.find('[data-testid="backup-status"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="backup-confirm-import"]').exists()).toBe(
      false,
    );
  });

  it("损坏 JSON 直接报错且不改动数据", async () => {
    localStorage.setItem("midi-jar-theme", JSON.stringify("dark"));
    mocks.openFile.mockResolvedValue({
      name: "bad.json",
      data: encode("oops"),
    });
    const wrapper = mountSection();
    await wrapper.find('[data-testid="backup-import"]').trigger("click");
    await flushPromises();
    expect(localStorage.getItem("midi-jar-theme")).toBe(JSON.stringify("dark"));
    expect(wrapper.find('[data-testid="backup-confirm-import"]').exists()).toBe(
      false,
    );
    const status = wrapper.find('[data-testid="backup-status"]');
    expect(status.exists()).toBe(true);
    expect(status.classes()).toContain("alert-error");
  });
});
