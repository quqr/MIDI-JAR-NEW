/**
 * abcjs 运行时入口。
 *
 * 单独成文件是为了让 adapter 用 `import("./abcjsRuntime")` 动态加载：
 * abcjs 约 500KB（gzip 150KB），若静态 import 会随路由 chunk 一起阻塞首屏，
 * 拆成独立 chunk 后页面先渲染、编辑器立即可用，渲染器在后台加载完再出谱。
 */
import abcjs from "abcjs";
export default abcjs;
