import { isTauri } from "@/utils/tauri";
import type { DialogFilter } from "@/types/tauri";
export function useFilePicker() {
  async function openFile(
    accept?: string,
  ): Promise<{ name: string; data: ArrayBuffer } | null> {
    if (isTauri()) {
      return openFileTauri(acceptToFilters(accept));
    }
    return openFileBrowser(accept);
  }
  async function saveFile(
    name: string,
    data: ArrayBuffer | Blob,
    mimeType?: string,
  ): Promise<void> {
    if (isTauri()) {
      return saveFileTauri(name, data);
    }
    return saveFileBrowser(name, data, mimeType);
  }
  return { openFile, saveFile };
}
function acceptToFilters(accept?: string): DialogFilter[] | undefined {
  if (!accept) return undefined;
  const extensions = accept
    .split(",")
    .map((s) => s.trim().replace(/^\./, ""))
    .filter(Boolean);
  if (extensions.length === 0) return undefined;
  return [{ name: "Files", extensions }];
}
function filterFromName(name: string): DialogFilter[] | undefined {
  const ext = name.split(".").pop();
  if (!ext || ext === name) return undefined;
  return [{ name: ext.toUpperCase(), extensions: [ext.toLowerCase()] }];
}
async function openFileTauri(filters?: DialogFilter[]): Promise<{
  name: string;
  data: ArrayBuffer;
} | null> {
  try {
    const api = window.tauriAPI;
    if (!api) return null;
    // Rust open_file_dialog 返回多选路径数组，本封装只取第一个
    const paths = await api.fileSystem.openFileDialog(filters);
    const filePath = paths?.[0];
    if (!filePath) return null;
    // Rust read_file 直接返回文件文本内容（Result<String,String> 序列化后就是字符串本身）
    const content = await api.fileSystem.readFile(filePath as string);
    const bytes = new TextEncoder().encode(content);
    const fileName =
      typeof filePath === "string"
        ? (filePath.split(/[/\\]/).pop() ?? "unknown")
        : "unknown";
    return { name: fileName, data: bytes.buffer as ArrayBuffer };
  } catch {
    return null;
  }
}
async function saveFileTauri(
  name: string,
  data: ArrayBuffer | Blob,
): Promise<void> {
  const api = window.tauriAPI;
  if (!api) return;
  const filePath = await api.fileSystem.saveFileDialog(
    name,
    filterFromName(name),
  );
  if (!filePath) return;
  const bytes =
    data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data;
  const tmpPath = await api.fileSystem.writeTempFile(bytes);
  await api.fileSystem.moveFile(tmpPath, filePath as string);
}
async function openFileBrowser(
  accept?: string,
): Promise<{ name: string; data: ArrayBuffer } | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.style.display = "none";
    if (accept) input.accept = accept;
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      try {
        const data = await file.arrayBuffer();
        resolve({ name: file.name, data });
      } catch {
        resolve(null);
      } finally {
        input.remove();
      }
    };
    input.oncancel = () => {
      resolve(null);
      input.remove();
    };
    document.body.appendChild(input);
    input.click();
  });
}
async function saveFileBrowser(
  name: string,
  data: ArrayBuffer | Blob,
  mimeType?: string,
): Promise<void> {
  const blob =
    data instanceof Blob
      ? data
      : new Blob([data], { type: mimeType ?? "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 100);
}
