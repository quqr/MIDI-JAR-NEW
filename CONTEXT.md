# CONTEXT — 领域术语表（Glossary）

音乐理论术语定义，附 tonal 库 API 映射，便于维护者定位实现。

## Root（根音）
音阶的主音（tonic）。数据层使用 ASCII 拼写（`C#`），UI 渲染层替换为 `♯`。
tonal API：`Scale.get().tonic`

## Scale Type（音阶类型）
不含根音的音程结构模板（如"大调""多利亚"）。
tonal API：`ScaleType.get().intervals`

## Scale（音阶）
Root + Scale Type 的实例（如"C 多利亚"）。
tonal API：`Scale.get("C dorian").notes`

## Interval Formula（音程公式）
相对根音的音程序列，键格式为"数字+质量"（`1P`/`2M`/`3m`），与 tonal 输出原样一致。
tonal API：`ScaleType.get().intervals`

## Semitone Formula（半音公式）
相邻音之间的半音差序列，由带八度的 midi 值差计算得出。
tonal API：`Note.midi()`（注意：无八度音名如 `"Db"` 返回 undefined，必须拼八度后转换）

## 数据形态约定
- **无八度音名**（pitch class name，如 `"C"`）：tonal 派生层
- **带八度 midi**（number）：键盘高亮与播放层
两者显式区分，禁止将无八度音名直接喂给 `Note.midi()`。
