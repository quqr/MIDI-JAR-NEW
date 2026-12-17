import { watch } from "vue";
import type { Directive } from "vue";
import { useSettingsStore } from "@/stores/settings";
import type { MagicSettings } from "@/types";
type AnimeAnimate = typeof import("animejs").animate;
let animateFn: AnimeAnimate | null = null;
let animatePromise: Promise<AnimeAnimate | null> | null = null;
/** animejs 首屏不加载：只在真正需要 hover/click 动效时按需拉取 */
function loadAnimate(): Promise<AnimeAnimate | null> {
  if (animateFn) return Promise.resolve(animateFn);
  if (!animatePromise) {
    animatePromise = import("animejs")
      .then((mod) => {
        animateFn = mod.animate;
        return animateFn;
      })
      .catch(() => null);
  }
  return animatePromise;
}
const NARROW_MEDIA = "(max-width: 768px)";
const HOVER_NONE_MEDIA = "(hover: none)";
const REDUCED_MOTION_MEDIA = "(prefers-reduced-motion: reduce)";
const DEFAULT_RGB = "132,0,255";
export function hexToRgbChannels(hex: string): string {
  let value = hex.trim().replace(/^#/, "");
  if (value.length === 3) {
    value = value
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const num = Number.parseInt(value, 16);
  if (Number.isNaN(num) || value.length !== 6) return DEFAULT_RGB;
  return `${(num >> 16) & 255},${(num >> 8) & 255},${num & 255}`;
}
interface MagicElementState {
  settingsStore: ReturnType<typeof useSettingsStore>;
  stopWatch: () => void;
  listeners: Array<[string, EventListener]>;
  animations: Set<{ pause(): void }>;
  ripples: Set<HTMLElement>;
  transformActive: boolean;
}
const states = new WeakMap<HTMLElement, MagicElementState>();
let narrowMql: MediaQueryList | null = null;
let hoverNoneMql: MediaQueryList | null = null;
let reducedMql: MediaQueryList | null = null;
function getNarrowMql(): MediaQueryList {
  return (narrowMql ??= window.matchMedia(NARROW_MEDIA));
}
function getHoverNoneMql(): MediaQueryList {
  return (hoverNoneMql ??= window.matchMedia(HOVER_NONE_MEDIA));
}
function getReducedMql(): MediaQueryList {
  return (reducedMql ??= window.matchMedia(REDUCED_MOTION_MEDIA));
}
function hoverEffectsAllowed(magic: MagicSettings): boolean {
  return (
    magic.enabled &&
    !getNarrowMql().matches &&
    !getHoverNoneMql().matches &&
    !getReducedMql().matches
  );
}
function runAnimation(
  state: MagicElementState,
  target: HTMLElement,
  params: Parameters<AnimeAnimate>[1],
): void {
  void loadAnimate().then((animate) => {
    if (!animate || states.get(target) !== state) return;
    const anim = animate(target, {
      ...params,
      onComplete: (self) => {
        state.animations.delete(self as unknown as { pause(): void });
      },
    });
    state.animations.add(anim as unknown as { pause(): void });
  });
}
function resetTransform(state: MagicElementState, el: HTMLElement): void {
  if (!state.transformActive) return;
  state.transformActive = false;
  runAnimation(state, el, {
    rotateX: 0,
    rotateY: 0,
    x: 0,
    y: 0,
    duration: 300,
    ease: "out(2)",
  });
}
function onMouseEnter(el: HTMLElement, state: MagicElementState): void {
  const magic = state.settingsStore.settings.magic;
  if (!hoverEffectsAllowed(magic)) return;
  el.style.setProperty("--glow-intensity", "1");
  state.transformActive = true;
  if (magic.tilt) {
    const entryAngle = magic.tiltMaxAngle * 0.5;
    runAnimation(state, el, {
      perspective: 1000,
      rotateX: entryAngle,
      rotateY: entryAngle,
      duration: 300,
      ease: "out(2)",
    });
  }
}
function onMouseMove(
  el: HTMLElement,
  state: MagicElementState,
  event: Event,
): void {
  const magic = state.settingsStore.settings.magic;
  if (!hoverEffectsAllowed(magic)) return;
  const e = event as MouseEvent;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const centerX = rect.width / 2;
  const centerY = rect.height / 2;
  el.style.setProperty("--glow-x", `${((x / rect.width) * 100).toFixed(2)}%`);
  el.style.setProperty("--glow-y", `${((y / rect.height) * 100).toFixed(2)}%`);
  el.style.setProperty("--glow-intensity", "1");
  if (magic.tilt) {
    const rotateX = ((y - centerY) / centerY) * -magic.tiltMaxAngle;
    const rotateY = ((x - centerX) / centerX) * magic.tiltMaxAngle;
    runAnimation(state, el, {
      perspective: 1000,
      rotateX,
      rotateY,
      duration: 100,
      ease: "out(2)",
    });
    state.transformActive = true;
  }
  if (magic.magnetism) {
    runAnimation(state, el, {
      x: (x - centerX) * magic.magnetismStrength,
      y: (y - centerY) * magic.magnetismStrength,
      duration: 300,
      ease: "out(2)",
    });
    state.transformActive = true;
  }
}
function onMouseLeave(el: HTMLElement, state: MagicElementState): void {
  const magic = state.settingsStore.settings.magic;
  if (!magic.enabled) return;
  el.style.setProperty("--glow-intensity", "0");
  if (hoverEffectsAllowed(magic)) {
    resetTransform(state, el);
  }
}
function onClick(
  el: HTMLElement,
  state: MagicElementState,
  event: Event,
): void {
  const magic = state.settingsStore.settings.magic;
  if (!magic.enabled || !magic.clickEffect) return;
  if (getReducedMql().matches) return;
  const e = event as MouseEvent;
  const rect = el.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  const size =
    magic.rippleSize *
    Math.max(
      Math.hypot(x, y),
      Math.hypot(rect.width - x, y),
      Math.hypot(x, rect.height - y),
      Math.hypot(rect.width - x, rect.height - y),
    );
  const ripple = document.createElement("span");
  ripple.className = "magic-ripple";
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${x - size / 2}px`;
  ripple.style.top = `${y - size / 2}px`;
  el.appendChild(ripple);
  state.ripples.add(ripple);
  void loadAnimate().then((animate) => {
    if (!animate || states.get(el) !== state) {
      ripple.remove();
      state.ripples.delete(ripple);
      return;
    }
    const anim = animate(ripple, {
      scale: [0, 1],
      opacity: [1, 0],
      duration: magic.rippleDuration,
      ease: "out(2)",
      onComplete: (self) => {
        state.animations.delete(self as unknown as { pause(): void });
        ripple.remove();
        state.ripples.delete(ripple);
      },
    });
    state.animations.add(anim as unknown as { pause(): void });
  });
}
function applySettings(el: HTMLElement, state: MagicElementState): void {
  const magic = state.settingsStore.settings.magic;
  el.style.setProperty("--glow-color", hexToRgbChannels(magic.glowColor));
  el.style.setProperty("--glow-strength", magic.glowIntensity.toString());
  el.style.setProperty("--glow-ring-width", `${magic.glowWidth}px`);
  el.classList.toggle("magic--border-glow", magic.enabled && magic.borderGlow);
  if (!magic.enabled) {
    resetTransform(state, el);
    el.style.setProperty("--glow-intensity", "0");
    for (const ripple of state.ripples) ripple.remove();
    state.ripples.clear();
  } else if (!magic.tilt && !magic.magnetism) {
    resetTransform(state, el);
  }
}
export const vMagic: Directive<HTMLElement, void> = {
  mounted(el) {
    if (el.closest("[data-magic]")) return;
    const settingsStore = useSettingsStore();
    const state: MagicElementState = {
      settingsStore,
      stopWatch: () => {},
      listeners: [],
      animations: new Set(),
      ripples: new Set(),
      transformActive: false,
    };
    states.set(el, state);
    el.dataset.magic = "";
    el.classList.add("magic-card");
    el.style.setProperty("--glow-radius", "300px");
    el.style.setProperty(
      "--glow-strength",
      settingsStore.settings.magic.glowIntensity.toString(),
    );
    const listeners: MagicElementState["listeners"] = [
      ["mouseenter", () => onMouseEnter(el, state)],
      ["mousemove", (e) => onMouseMove(el, state, e)],
      ["mouseleave", () => onMouseLeave(el, state)],
      ["click", (e) => onClick(el, state, e)],
    ];
    state.listeners = listeners;
    for (const [type, handler] of listeners) {
      el.addEventListener(type, handler);
    }
    state.stopWatch = watch(
      () => settingsStore.settings.magic,
      () => applySettings(el, state),
      { deep: true, immediate: true },
    );
  },
  unmounted(el) {
    const state = states.get(el);
    if (!state) return;
    states.delete(el);
    state.stopWatch();
    for (const [type, handler] of state.listeners) {
      el.removeEventListener(type, handler);
    }
    for (const anim of state.animations) anim.pause();
    state.animations.clear();
    for (const ripple of state.ripples) ripple.remove();
    state.ripples.clear();
    el.classList.remove("magic-card", "magic--border-glow");
    delete el.dataset.magic;
  },
};
