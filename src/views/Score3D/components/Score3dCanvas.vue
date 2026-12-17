<template>
  <!-- z-0 创建 stacking context，把 three.js canvas 限制在容器内部，
       避免突破到外层覆盖顶部 UI 与播放控制面板 -->
  <div ref="containerRef" class="absolute inset-0 overflow-hidden z-0">
    <!-- three.js WebGLRenderer 的 canvas：必须显式 w-full h-full，
         防止 canvas.width 属性反噬 CSS 尺寸；touch-none 保证触屏拖拽不滚动页面。
         指针交互（左键旋转 / 滚轮缩放 / 右键平移）由 OrbitControls 接管（ADR 0018） -->
    <canvas
      ref="canvasRef"
      class="block w-full h-full touch-none cursor-grab active:cursor-grabbing"
      :aria-label="$t('score3d.viewport')"
    />
  </div>
</template>
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";
import type { Score3dEngine } from "../engine/Score3dEngine";
const emit = defineEmits<{
  (e: "ready", engine: Score3dEngine): void;
}>();
const containerRef = ref<HTMLDivElement>();
const canvasRef = ref<HTMLCanvasElement>();
let engine: Score3dEngine | null = null;
let resizeObserver: ResizeObserver | null = null;
let disposed = false;
onMounted(async () => {
  const canvas = canvasRef.value;
  const container = containerRef.value;
  if (!canvas || !container) return;
  // three.js 体积大：挂载后再按需加载引擎，避免阻塞路由 chunk
  const { Score3dEngine } = await import("../engine/Score3dEngine");
  if (disposed) return;
  engine = new Score3dEngine(canvas);
  const doResize = () => {
    if (!engine) return;
    const rect = container.getBoundingClientRect();
    engine.resize(Math.max(1, rect.width), Math.max(1, rect.height));
  };
  doResize();
  resizeObserver = new ResizeObserver(doResize);
  resizeObserver.observe(container);
  engine.start();
  emit("ready", engine);
});
onUnmounted(() => {
  disposed = true;
  resizeObserver?.disconnect();
  resizeObserver = null;
  engine?.dispose();
  engine = null;
});
defineExpose({
  getEngine: () => engine,
});
</script>
