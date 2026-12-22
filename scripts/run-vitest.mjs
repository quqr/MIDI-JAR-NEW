import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

// Windows 沿用调用方的小写盘符时，Vitest 会在部分环境丢失 runner 上下文
// （setup 文件报 "Vitest failed to find the runner"）。启动前统一转成大写。
function normalizeCwdDriveLetter(dir) {
  if (process.platform !== "win32") return dir;
  return dir.replace(/^([a-z]):/, (_match, drive) => `${drive.toUpperCase()}:`);
}

const cwd = normalizeCwdDriveLetter(process.cwd());
const vitestBin = path.resolve(cwd, "node_modules", "vitest", "vitest.mjs");
if (!existsSync(vitestBin)) {
  console.error(`未找到 Vitest 入口：${vitestBin}`);
  process.exit(1);
}

const child = spawn(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd,
  stdio: "inherit",
  env: process.env,
});
child.on("error", (error) => {
  console.error("启动 Vitest 失败：", error);
  process.exit(1);
});
child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
