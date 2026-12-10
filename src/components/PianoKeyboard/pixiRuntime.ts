/**
 * PianoKeyboard 的 pixi 运行时入口。
 *
 * 直接 `await import("pixi.js")` 拿到的是整库命名空间对象，打包器无法判断
 * 哪些导出会被用到，于是 tree-shaking 失效（实测 544KB → 848KB）。
 * 用一层只转发所需符号的门面，让动态 import 的命名空间收敛到这两个 API。
 */
export { Application, Container } from "pixi.js";
