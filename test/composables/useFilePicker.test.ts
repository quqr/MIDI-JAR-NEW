import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/tauri", () => ({
  isTauri: () => true,
}));

afterEach(() => {
  delete (window as unknown as { tauriAPI?: unknown }).tauriAPI;
});

describe("useFilePicker Tauri 二进制读取", () => {
  it("通过 readFileBytes 读取 .mxl 等二进制文件，不按 UTF-8 文本解码", async () => {
    const readFile = vi.fn();
    const readFileBytes = vi.fn(async () => [1, 2, 255]);
    (window as unknown as { tauriAPI: unknown }).tauriAPI = {
      fileSystem: {
        openFileDialog: vi.fn(async () => ["C:\\scores\\demo.mxl"]),
        readFile,
        readFileBytes,
      },
    };
    const { useFilePicker } = await import("@/composables/useFilePicker");
    const picked = await useFilePicker().openFile(".musicxml,.xml,.mxl");
    expect(picked).not.toBeNull();
    expect(picked!.name).toBe("demo.mxl");
    expect([...new Uint8Array(picked!.data)]).toEqual([1, 2, 255]);
    expect(readFileBytes).toHaveBeenCalledWith("C:\\scores\\demo.mxl");
    expect(readFile).not.toHaveBeenCalled();
  });
});
