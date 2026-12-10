import { fileURLToPath, URL } from "node:url";
import { resolve } from "path";
import { writeFileSync } from "node:fs";
import { defineConfig } from "vite";
import Vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
const isDevEnv = process.env.NODE_ENV === "development";
const isWebBuild = !!process.env.VITE_WEB;
function writeResolvedDevPort() {
  return {
    name: "write-resolved-dev-port",
    configureServer(server: any) {
      server.httpServer?.once("listening", () => {
        const addr = server.httpServer?.address();
        if (addr && typeof addr === "object") {
          const port = (addr as { port: number }).port;
          const target = fileURLToPath(
            new URL("./src-tauri/dev-server-port", import.meta.url),
          );
          try {
            writeFileSync(target, String(port), "utf-8");
            server.config.logger.info(
              `dev server resolved on port ${port} (written to src-tauri/dev-server-port for Tauri)`,
            );
          } catch (e) {
            server.config.logger.warn(`failed to write dev-server-port: ${e}`);
          }
        }
      });
    },
  };
}
export default defineConfig(() => {
  return {
    resolve: {
      extensions: [".mjs", ".js", ".ts", ".less", ".vue", ".json", ".scss"],
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    base: isWebBuild ? "/MIDI-JAR-NEW/" : "./",
    clearScreen: false,
    server: {
      port: 5173,
      strictPort: false,
      watch: {
        ignored: ["**/src-tauri/target/**"],
        usePolling: true,
      },
    },
    preview: {
      port: 4173,
      strictPort: false,
    },
    build: {
      sourcemap: isDevEnv,
      minify: true,
      outDir: resolve("./dist"),
      chunkSizeWarningLimit: 1000,
      rollupOptions: {
        input: resolve(import.meta.dirname, "index.html"),
        output: {
          manualChunks(id) {
            // 注意：不要给 pixi.js 单独固定分块（曾经有过 return "pixi"）。
            // 一旦固定，rolldown 会把共享的 __vitePreload 助手也放进这个块
            // （pixi 内部有动态 import，需要该助手），于是入口、useVstAudio
            // 等首屏模块都得静态 import 整个 pixi 块，首屏白下载 500KB+。
            // 让 rolldown 自行拆分后，pixi 变成按需共享块（Geometry /
            // WebGLRenderer / CanvasRenderer 等），助手回到自己的小块。
            if (id.includes("preload-helper")) return "vite-preload";
            if (id.includes("node_modules")) {
              if (/node_modules\/(vue|vue-router|pinia)\//.test(id))
                return "vue";
              if (/node_modules\/(tonal|@tonaljs)\//.test(id)) return "tonal";
              if (/node_modules\/vexflow\//.test(id)) return "vexflow";
              if (/node_modules\/abcjs\//.test(id)) return "abcjs";
              if (/node_modules\/@vue-flow\//.test(id)) return "vueflow";
              if (/node_modules\/tone\//.test(id)) return "tone";
            }
          },
        },
      },
    },
    plugins: [Vue(), tailwindcss(), writeResolvedDevPort()],
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./vitest.setup.ts"],
      include: ["test/**/*.test.ts", "src/**/*.test.ts"],
      exclude: ["node_modules", "dist"],
      server: {
        deps: {
          inline: ["tone"],
        },
      },
    },
  };
});
