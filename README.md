# MIDI-JAR

面向 MIDI 键盘玩家的桌面 / Web 工具集：实时和弦检测与可视化、瀑布流钢琴、MIDI 文件播放、调音、乐理词典、乐谱可视化与视唱练耳。

- **桌面端**：基于 [Tauri 2](https://v2.tauri.app/)（Rust），默认使用内置钢琴采样发声，可切换为本地 VST3 插件。
- **Web 端**：基于 Web MIDI API，无需安装即可在浏览器中使用，开箱即有内置钢琴采样音色；VST3 宿主仅桌面端可用。

## 功能模块

模块清单以 `src/router/index.ts` 与 `src/views/Home.vue` 为准，路由采用 Hash 模式。

| 模块                       | 路径                | 说明                                                                         |
| -------------------------- | ------------------- | ---------------------------------------------------------------------------- |
| 和弦显示 Chord Display     | `/chords/:moduleId` | 实时检测演奏的和弦，在五线谱、钢琴键盘与和弦名上可视化；支持多个可配置模块。 |
| 和弦词典 Chord Dictionary  | `/chord-dictionary` | 查询、分组浏览和弦的结构与排列，可试听。                                     |
| 瀑布流钢琴 Waterfall Piano | `/waterfall-piano`  | 基于 PixiJS 的瀑布流音符可视化，支持 MIDI 文件回放与录制。                   |
| 和弦测验 Chord Quiz        | `/chord-quiz`       | 系统出题、用户按音级作答的听辨与乐理测验，含成绩单与掌握度记录。             |
| 调音器 Tuner               | `/tuner`            | 基于 McLeod 音高检测法的实时调音器，音分、频谱与电平显示。                   |
| 乐谱滚动 Score Scroll      | `/score-scroll`     | 载入 MusicXML，随播放滚动二维谱面并呈现音符命中特效。                        |
| 五度圈 Circle of Fifths    | `/circle-of-fifths` | 十二调性五度关系图，可试听音阶、顺阶和弦与移调和弦进行。                     |
| 节拍器 Metronome           | `/metronome`        | 合成点击声节拍器，拍号、重音与细分实时可视化。                               |
| 音源 VST3                  | `/vst`              | 加载本机 VST3 插件作为音源（仅桌面端，Web 端不显示入口）。                   |
| 音阶探索 Scale Explorer    | `/scale-explorer`   | 探索 20+ 种音阶类型，支持钢琴键盘高亮与音频试听。                            |
| ABC 记谱法 Abc Notation    | `/abc-notation`     | 编辑 ABC 文本，实时预览五线谱并导出 MIDI。                                   |
| 四部和声工作台 SATB        | `/satb-workbench`   | 四部和声编辑与声部进行检查。                                                 |
| MIDI 路由 Routing          | `/settings/routing` | 配置 MIDI 输入 / 输出设备与内部信号路由。                                    |
| MIDI 调试器 Debugger       | `/settings/debug`   | 监控与调试 MIDI 消息。                                                       |
| 设置 Settings              | `/settings`         | 通用、光标、记谱、和弦显示、钢琴、调试等 Schema 驱动的偏好设置。             |
| 三维乐谱 3D Score          | `/score-3d`         | 把整首曲子铺入三维空间、随播放推进视角（开发中，路由可达但未接入首页导航）。 |

## 技术栈

| 分类     | 选型                                                                                  |
| -------- | ------------------------------------------------------------------------------------- |
| 框架     | Vue 3.5 + TypeScript 6.0 + Vite 8                                                     |
| 桌面壳   | Tauri 2（Rust）                                                                       |
| 状态管理 | Pinia 4                                                                               |
| 国际化   | vue-i18n（简体中文 / English）                                                        |
| 样式     | TailwindCSS 4 + daisyUI 5（UI 仅用 daisyUI / Tailwind 工具类，自定义 CSS 限于渲染层） |
| 乐理     | `tonal` 6 / `@tonaljs/chord`、`@tonaljs/core` 等                                      |
| 记谱     | VexFlow 5、OpenSheetMusicDisplay 3（MusicXML）、abcjs（ABC）                          |
| 渲染     | PixiJS 8（瀑布流 / 特效）、Three.js（三维乐谱）、Vue Flow（路由图）                   |
| 发声     | Tone.js（内置钢琴采样，默认）、VST3（子进程宿主，桌面端可切换）                       |
| MIDI     | Web MIDI API（浏览器）/ Tauri 命令通道（桌面端）、`@tonejs/midi`（文件读写）          |
| 测试     | Vitest 5 + @vue/test-utils + jsdom                                                    |
| 质量     | oxlint（lint）、oxfmt（format）、vue-tsc（类型检查）                                  |

> TypeScript 固定在 6.0.3：TS 7 移除了 `typescript/lib/tsc` 与 `ts.sys`，与当前 `vue-tsc` / `@vue/compiler-sfc` 不兼容。

## 环境要求

- **Node.js**：`>= 20.0.0`（`package.json` 声明 `packageManager: npm@12.2.3`；CI 使用 Node.js 22 LTS）
- **Rust 工具链**：仅桌面端构建（`tauri:dev` / `tauri:build`）需要
- **浏览器**：Web 端需支持 Web MIDI API（建议 Chrome / Edge 并允许 MIDI 设备访问）

### 依赖安装说明

仓库按约定**不提交** `package-lock.json` 与 `.npmrc`，本地安装请执行：

```bash
npm install --legacy-peer-deps
```

- `--legacy-peer-deps` 用于绕过 `vite` 对 `sass@^1.70.0` 的 peerOptional 声明：项目已升级到 `sass@2.3.0`，且代码内没有 `.scss` / `.sass` 文件，对运行无影响。
- 若默认镜像源报 `ETARGET`（尚未同步 `@tonaljs/chord@6.9.1`），可追加 `--registry=https://registry.npmjs.org`。
- 已知漏洞通过 `package.json` 的 `overrides` 约束（`@vue/test-utils` 的测试依赖链），无需锁文件即可保持 `npm audit` 为 0。

### VST3 宿主（仅桌面端）

桌面端可在「设置 → 通用」或 VST 页把发声引擎在内置钢琴采样与本地 VST3 插件之间切换。

- 无需额外构建步骤：扫描与加载在桌面应用内完成，标准目录（如 `%CommonProgramFiles%\VST3`）自动枚举，也可追加自定义目录。
- 扫描逐插件容错：单个插件内省失败只记为「跳过」并附原因，不中断整轮扫描；目录枚举失败才进入「扫描未完成」错误态。
- 宿主通过 `--vst-host` 启动**独立子进程**，以 stdin / stdout JSON-RPC 通信，并带超时清理与崩溃检测。插件崩溃不会直接带崩主应用，会进入错误态并提供重新加载入口。

## 快速开始

```bash
# 安装依赖
npm install --legacy-peer-deps

# 启动 Web 开发服务器（默认 http://localhost:5173）
npm run dev

# 或在桌面窗口中开发（需 Rust 工具链）
npm run tauri:dev
```

## 常用命令

| 命令                                                          | 说明                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------ |
| `npm run dev`                                                 | 启动 Vite 开发服务器                                         |
| `npm run build`                                               | 格式化 + 类型检查 + 构建桌面 / 本地产物到 `dist/`            |
| `npm run build:web`                                           | 以 `VITE_WEB=true` 构建 Web 产物（base 为 `/MIDI-JAR-NEW/`） |
| `npm run build:verify`                                        | 仅类型检查 + 构建，不触发格式化                              |
| `npm run preview`                                             | 本地预览构建产物                                             |
| `npm test`                                                    | 运行 Vitest 测试套件                                         |
| `npm run test:watch`                                          | 监听模式运行测试                                             |
| `npm run test:coverage`                                       | 运行测试并生成覆盖率报告                                     |
| `npm run lint` / `npm run lint:fix`                           | oxlint 检查 / 自动修复                                       |
| `npm run format:check` / `npm run format:fix`                 | oxfmt 格式检查 / 自动格式化                                  |
| `npm run type-check`                                          | vue-tsc 类型检查                                             |
| `npm run audit`                                               | 检查依赖漏洞（`moderate` 及以上）                            |
| `npm run analyze`                                             | 生成构建包体积可视化                                         |
| `npm run tauri:dev`                                           | 启动桌面开发窗口                                             |
| `npm run tauri:build` / `tauri:build:win` / `tauri:build:mac` | 构建桌面安装包（通用 / Windows NSIS / macOS DMG）            |

## 构建与部署

`.github/workflows/deploy-web.yml` 负责将 Web 版部署到 GitHub Pages：

- 推送到 `web` 分支自动部署；`main` 及其他分支可通过 `workflow_dispatch` 手动触发。
- 安装使用 `npm install --legacy-peer-deps --no-audit --no-fund`，构建执行 `npm run build:web`。
- 所有官方 action 固定到 Node.js 24 运行时大版本：`checkout@v7`、`setup-node@v7`、`configure-pages@v6`、`upload-pages-artifact@v5`、`deploy-pages@v5`；`setup-node` 关闭 `package-manager-cache` 以避免依赖不存在的锁文件。
- 同一 Pages 站点使用 `concurrency.group: pages` 串行化，避免多分支部署互相取消。

## 项目文档

- [CONTEXT.md](./CONTEXT.md)：领域术语表与 tonal API 映射、数据形态和 UI 约定。
- [docs/PROJECT_MASTER.md](./docs/PROJECT_MASTER.md)：项目主文档、架构决策与代码 / 文档一致性清单。

## Credits

- 本项目基于上游仓库 [la-jarre-a-son/midi-jar](https://github.com/la-jarre-a-son/midi-jar) 构建与扩展。
- 内置钢琴样本取自 [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)（每 3 个半音一个、单力度层，A1–C8），许可为 [CC-BY 3.0](https://creativecommons.org/licenses/by/3.0/)，署名与来源见 `public/samples/piano/NOTICE.txt`。

## License

[MIT](./LICENSE)
