<script setup lang="ts">
import { computed, ref, watch, onMounted, onUnmounted } from "vue";
import {
  animate,
  createAnimatable,
  createSpring,
  type AnimatableObject,
} from "animejs";
import { isInTune } from "../utils/pitchMath";
const props = defineProps<{
  cents: number | null;
  active: boolean;
}>();
const RADIUS = 80;
const CX = 100;
const CY = 100;
const MAX_DEG = 75;
const prefersReducedMotion =
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const needleGroup = ref<SVGGElement>();
const inTuneDot = ref<SVGCircleElement>();
let needleAnim: AnimatableObject | null = null;
let pulseAnim: ReturnType<typeof animate> | null = null;
let wasExact = false;
function centsToAngle(cents: number): number {
  const clamped = Math.max(-50, Math.min(50, cents));
  return (clamped / 50) * MAX_DEG;
}
function polar(deg: number, radius: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: CX + radius * Math.cos(rad), y: CY + radius * Math.sin(rad) };
}
const ticks = computed(() => {
  const list: {
    from: { x: number; y: number };
    to: { x: number; y: number };
    major: boolean;
    label: string | null;
    labelPos: { x: number; y: number };
  }[] = [];
  for (let c = -50; c <= 50; c += 10) {
    const deg = (c / 50) * MAX_DEG;
    const major = c === 0 || Math.abs(c) === 50;
    list.push({
      from: polar(deg, RADIUS),
      to: polar(deg, major ? RADIUS - 10 : RADIUS - 6),
      major,
      label: major ? String(c) : null,
      labelPos: polar(deg, RADIUS + 8),
    });
  }
  return list;
});
const exactArc = computed(() => {
  const start = polar((-5 / 50) * MAX_DEG, RADIUS);
  const end = polar((5 / 50) * MAX_DEG, RADIUS);
  return `M ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y}`;
});
const nearArc = computed(() => {
  const start = polar((-10 / 50) * MAX_DEG, RADIUS - 2);
  const end = polar((10 / 50) * MAX_DEG, RADIUS - 2);
  return `M ${start.x} ${start.y} A ${RADIUS - 2} ${RADIUS - 2} 0 0 1 ${end.x} ${end.y}`;
});
const needleAngle = computed(() =>
  props.cents === null ? 0 : centsToAngle(props.cents),
);
const isExact = computed(
  () => props.active && props.cents !== null && isInTune(props.cents).exact,
);
watch(needleAngle, (angle) => {
  needleAnim?.rotate(angle);
});
watch(isExact, (exact) => {
  if (!exact || wasExact || prefersReducedMotion || !inTuneDot.value) {
    wasExact = exact;
    return;
  }
  wasExact = exact;
  pulseAnim?.cancel();
  pulseAnim = animate(inTuneDot.value, {
    scale: [1, 1.4, 1],
    duration: 350,
    ease: "outQuad",
  });
});
function initAnimatable(): void {
  if (needleAnim || !needleGroup.value) return;
  needleAnim = createAnimatable(needleGroup.value, {
    rotate: {
      unit: "deg",
      duration: prefersReducedMotion ? 100 : 300,
      ease: createSpring({ stiffness: 260, damping: 18 }),
    },
  });
}
onMounted(() => {
  initAnimatable();
});
onUnmounted(() => {
  pulseAnim?.revert();
  pulseAnim = null;
  needleAnim?.revert();
  needleAnim = null;
});
</script>
<template>
  <div
    class="w-full flex justify-center"
    role="img"
    :aria-label="$t('tuner.indicator.ariaLabel')"
  >
    <svg
      viewBox="0 0 200 118"
      class="w-full max-w-md"
      :class="active ? 'opacity-100' : 'opacity-60'"
    >
      
      <g class="text-base-content/40">
        <template v-for="(tick, i) in ticks" :key="i">
          <line
            :x1="tick.from.x"
            :y1="tick.from.y"
            :x2="tick.to.x"
            :y2="tick.to.y"
            :stroke-width="tick.major ? 2 : 1"
            :class="
              tick.major ? 'stroke-base-content/60' : 'stroke-base-content/30'
            "
            stroke-linecap="round"
          />
          <text
            v-if="tick.label !== null"
            :x="tick.labelPos.x"
            :y="tick.labelPos.y"
            text-anchor="middle"
            class="fill-base-content/50 text-[7px]"
          >
            {{ tick.label }}
          </text>
        </template>
      </g>
      
      <path
        :d="exactArc"
        class="stroke-success"
        stroke-width="4"
        fill="none"
        stroke-linecap="round"
      />
      <path
        :d="nearArc"
        class="stroke-warning/50"
        stroke-width="2"
        fill="none"
        stroke-linecap="round"
      />
      
      
      <circle
        ref="inTuneDot"
        :cx="CX"
        :cy="CY - RADIUS"
        r="4"
        style="transform-box: fill-box; transform-origin: center"
        :class="isExact ? 'fill-success' : 'fill-base-content/20'"
      />
      <!-- 指针：transform-origin 固定为表盘轴心 (CX, CY)，
           避免 CSS transform 默认绕 viewBox 中心旋转 -->
      <g
        ref="needleGroup"
        style="transform-box: view-box; transform-origin: 100px 100px"
      >
        <line
          :x1="CX"
          :y1="CY"
          :x2="CX"
          :y2="CY - RADIUS + 12"
          class="stroke-base-content"
          stroke-width="2.5"
          stroke-linecap="round"
        />
      </g>
      <circle :cx="CX" :cy="CY" r="5" class="fill-base-content" />
    </svg>
  </div>
</template>
