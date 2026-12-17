<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch, computed, nextTick } from "vue";
import { useRoute } from "vue-router";
import { useSettingsStore } from "@/stores/settings";
const route = useRoute();
const settingsStore = useSettingsStore();
const innerPointer = ref<HTMLElement>();
const outerPointer = ref<HTMLElement>();
let innerAnim: any = null;
let outerAnim: any = null;
let isHovering = false;
let halfElementWidth = 6;
let halfElementWidth2 = 21;
let latestX = 0,
  latestY = 0;
let rafPending = false;
const isHoverState = ref(false);
const hoveredRect = ref<{
  width: number;
  height: number;
  left: number;
  top: number;
  borderRadius: string;
} | null>(null);
const cursorSettings = computed(() => settingsStore.settings.cursor);
function resolveColor(source: "custom" | "theme", value: string): string {
  if (source === "theme") {
    return `var(--color-${value})`;
  }
  return value;
}
const INTERACTIVE_SELECTOR = [
  "a[href]",
  "button",
  "input",
  "select",
  "li",
  "summary",
  '[role="button"]',
  '[role="link"]',
  ".btn",
  ".toggle",
  ".swap",
  ".drawer-toggle",
  ".vue-flow__node",
  ".wire-delete-btn",
  ".cursor-interactive",
].join(",");
function findInteractiveTarget(el: HTMLElement): HTMLElement | null {
  return el.closest(INTERACTIVE_SELECTOR) as HTMLElement | null;
}
function resolveBorderRadiusPx(
  style: CSSStyleDeclaration,
  rect: DOMRect,
): number {
  const br = style.borderRadius;
  if (!br || br === "none") return Math.min(rect.width, rect.height) / 2;
  if (br.endsWith("%")) {
    const pct = parseFloat(br);
    return (pct / 100) * Math.min(rect.width, rect.height);
  }
  const px = parseFloat(br);
  return Number.isNaN(px) ? Math.min(rect.width, rect.height) / 2 : px;
}
let animToken = 0;
async function initAnimatables(): Promise<void> {
  if (innerAnim || !innerPointer.value || !outerPointer.value) return;
  const token = ++animToken;
  const { createAnimatable } = await import("animejs");
  if (
    token !== animToken ||
    innerAnim ||
    !innerPointer.value ||
    !outerPointer.value
  ) {
    return;
  }
  const oSize = cursorSettings.value.outerSize;
  innerAnim = createAnimatable(innerPointer.value, {
    x: 0,
    y: 0,
    scale: 1,
    unit: "px",
    duration: cursorSettings.value.followDuration,
    ease: "out(2)",
  });
  outerAnim = createAnimatable(outerPointer.value, {
    x: 0,
    y: 0,
    scale: 1,
    width: oSize,
    height: oSize,
    borderRadius: oSize / 2,
    unit: "px",
    duration: cursorSettings.value.hoverDuration,
    ease: "out(3)",
  });
}
function resetHoverState() {
  isHovering = false;
  isHoverState.value = false;
  hoveredRect.value = null;
  if (outerAnim) {
    outerAnim.width(halfElementWidth2 * 2);
    outerAnim.height(halfElementWidth2 * 2);
    outerAnim.borderRadius(halfElementWidth2);
  }
}
function setPosition(x: number, y: number) {
  if (!innerAnim || !outerAnim) return;
  innerAnim.x(x - halfElementWidth);
  innerAnim.y(y - halfElementWidth);
  if (!isHovering) {
    outerAnim.x(x - halfElementWidth2);
    outerAnim.y(y - halfElementWidth2);
  }
}
const handleMouseMove = (e: MouseEvent) => {
  latestX = e.clientX;
  latestY = e.clientY;
  if (!rafPending) {
    rafPending = true;
    requestAnimationFrame(() => {
      setPosition(latestX, latestY);
      rafPending = false;
    });
  }
};
const handleMouseOver = (event: MouseEvent) => {
  const target = findInteractiveTarget(event.target as HTMLElement);
  if (!target) return;
  const mode = cursorSettings.value.hoverMode;
  if (mode === "none") return;
  isHovering = true;
  isHoverState.value = true;
  const rect = target.getBoundingClientRect();
  const style = window.getComputedStyle(target);
  hoveredRect.value = {
    width: rect.width,
    height: rect.height,
    left: rect.left,
    top: rect.top,
    borderRadius: style.borderRadius,
  };
  if (outerAnim) {
    outerAnim.x(rect.left);
    outerAnim.y(rect.top);
    outerAnim.width(rect.width);
    outerAnim.height(rect.height);
    outerAnim.borderRadius(resolveBorderRadiusPx(style, rect));
  }
};
const handleMouseOut = (event: MouseEvent) => {
  const target = findInteractiveTarget(event.target as HTMLElement);
  const relatedTarget =
    event.relatedTarget instanceof HTMLElement
      ? findInteractiveTarget(event.relatedTarget)
      : null;
  if (target && target !== relatedTarget) {
    resetHoverState();
  }
};
const handleMouseDown = () => {
  const p = cursorSettings.value.pulseScale;
  if (innerAnim) innerAnim.scale(p);
  if (outerAnim) outerAnim.scale(Math.min(0.95, p + 0.25));
};
const handleMouseUp = () => {
  if (innerAnim) innerAnim.scale(1);
  if (outerAnim) outerAnim.scale(1);
};
async function registerListeners() {
  if (window.matchMedia("(pointer:fine)").matches) {
    document.body.style.cursor = "none";
    await nextTick();
    void initAnimatables();
    document.body.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseover", handleMouseOver);
    window.addEventListener("mouseout", handleMouseOut);
    window.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mouseup", handleMouseUp);
  }
}
function unregisterListeners() {
  animToken++;
  document.body.style.cursor = "default";
  document.body.removeEventListener("mousemove", handleMouseMove);
  window.removeEventListener("mouseover", handleMouseOver);
  window.removeEventListener("mouseout", handleMouseOut);
  window.removeEventListener("mousedown", handleMouseDown);
  window.removeEventListener("mouseup", handleMouseUp);
  if (innerAnim) {
    innerAnim.revert();
    innerAnim = null;
  }
  if (outerAnim) {
    outerAnim.revert();
    outerAnim = null;
  }
}
watch(
  () => route.path,
  () => {
    resetHoverState();
  },
);
watch(
  () => cursorSettings.value.enabled,
  (enabled) => {
    if (enabled) {
      halfElementWidth = cursorSettings.value.innerSize / 2;
      halfElementWidth2 = cursorSettings.value.outerSize / 2;
      registerListeners();
    } else {
      unregisterListeners();
      resetHoverState();
    }
  },
);
watch(
  () => [cursorSettings.value.innerSize, cursorSettings.value.outerSize],
  () => {
    halfElementWidth = cursorSettings.value.innerSize / 2;
    halfElementWidth2 = cursorSettings.value.outerSize / 2;
    if (outerAnim && !isHovering) {
      outerAnim.width(halfElementWidth2 * 2);
      outerAnim.height(halfElementWidth2 * 2);
      outerAnim.borderRadius(halfElementWidth2);
    }
  },
);
watch(
  () => [
    cursorSettings.value.followDuration,
    cursorSettings.value.hoverDuration,
  ],
  () => {
    if (innerAnim) {
      innerAnim.revert();
      innerAnim = null;
    }
    if (outerAnim) {
      outerAnim.revert();
      outerAnim = null;
    }
    nextTick().then(() => initAnimatables());
  },
);
const innerPointerStyle = computed(() => {
  const s = cursorSettings.value;
  return {
    width: `${s.innerSize}px`,
    height: `${s.innerSize}px`,
    backgroundColor: resolveColor(s.innerColorSource, s.innerColor),
    mixBlendMode: s.blendMode,
  };
});
const outerPointerStyle = computed(() => {
  const s = cursorSettings.value;
  const hover = hoveredRect.value;
  const isHover =
    isHoverState.value && hover !== null && s.hoverMode !== "none";
  if (isHover) {
    const isCover = s.hoverMode === "cover";
    return {
      backgroundColor: isCover
        ? resolveColor(s.outerColorSource, s.outerColor)
        : "transparent",
      mixBlendMode: s.blendMode,
      boxShadow: isCover
        ? "none"
        : `inset 0 0 0 2px ${resolveColor(s.hoverRingColorSource, s.hoverRingColor)}`,
    };
  }
  return {
    backgroundColor: resolveColor(s.outerColorSource, s.outerColor),
    mixBlendMode: s.blendMode,
    boxShadow: "none",
  };
});
onMounted(async () => {
  halfElementWidth = cursorSettings.value.innerSize / 2;
  halfElementWidth2 = cursorSettings.value.outerSize / 2;
  if (cursorSettings.value.enabled) {
    registerListeners();
  }
});
onUnmounted(() => {
  unregisterListeners();
});
</script>
<template>
  <Teleport to="body">
    <div
      v-if="cursorSettings.enabled"
      ref="innerPointer"
      class="fixed top-0 left-0 rounded-full pointer-events-none z-cursor will-change-transform"
      :style="innerPointerStyle"
    />
    <div
      v-if="cursorSettings.enabled"
      ref="outerPointer"
      class="fixed top-0 left-0 pointer-events-none z-cursor will-change-transform"
      :style="outerPointerStyle"
    />
  </Teleport>
</template>
