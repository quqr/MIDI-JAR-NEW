import { animate } from "animejs";
export type Revertible = { revert: () => void };
export function motionEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
export function createMotionScope() {
  let running: Revertible[] = [];
  function track<T extends Revertible>(
    animation: T | null | undefined,
  ): T | null {
    if (!animation) return null;
    running.push(animation);
    return animation;
  }
  function dispose(): void {
    for (const animation of running) animation.revert();
    running = [];
  }
  return { track, dispose };
}
export function drawStroke(
  target: SVGGeometryElement | null | undefined,
  options: { duration?: number; delay?: number } = {},
): Revertible | null {
  if (!target || !motionEnabled()) return null;
  const { duration = 620, delay = 0 } = options;
  let length = 0;
  try {
    length = target.getTotalLength();
  } catch {
    return null;
  }
  if (!length) return null;
  target.style.strokeDasharray = `${length}px`;
  target.style.strokeDashoffset = `${length}px`;
  return animate(target, {
    strokeDashoffset: [`${length}px`, "0px"],
    duration,
    delay,
    ease: "outQuad",
  });
}
export function countUp(
  target: Element | null | undefined,
  to: number,
  options: { duration?: number } = {},
): Revertible | null {
  if (!target) return null;
  const { duration = 420 } = options;
  if (!motionEnabled()) {
    target.textContent = String(to);
    return null;
  }
  const carrier = { value: Number(target.textContent) || 0 };
  return animate(carrier, {
    value: to,
    duration,
    ease: "outExpo",
    onUpdate: () => {
      target.textContent = String(Math.round(carrier.value));
    },
  });
}
