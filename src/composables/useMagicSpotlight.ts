import { watch } from "vue";
import router from "@/router";
import { useSettingsStore } from "@/stores/settings";
import { hexToRgbChannels } from "@/directives/magic";
const SPOTLIGHT_RADIUS = 300; // 参考实现 DEFAULT_SPOTLIGHT_RADIUS（old hard-coded fallback）
const SPOTLIGHT_MAX_OPACITY = 0.8; // old hard-coded fallback
const NARROW_MEDIA = "(max-width: 768px)";
const HOVER_NONE_MEDIA = "(hover: none)";
let started = false;
let spotlightEl: HTMLElement | null = null;
let spotAnim: {
  left: (v: number) => void;
  top: (v: number) => void;
  opacity: (v: number) => void;
  revert: () => void;
} | null = null;
function calculateSpotlightValues(radius: number): {
  proximity: number;
  fadeDistance: number;
} {
  return { proximity: radius * 0.5, fadeDistance: radius * 0.75 };
}
function handleDocumentMove(event: MouseEvent): void {
  if (!spotlightEl || !spotAnim) return;
  const magic = useSettingsStore().settings.magic;
  const radius = magic.spotlightRadius ?? SPOTLIGHT_RADIUS;
  const maxOpacity = magic.spotlightOpacity ?? SPOTLIGHT_MAX_OPACITY;
  const { proximity, fadeDistance } = calculateSpotlightValues(radius);
  const cards = document.querySelectorAll<HTMLElement>("[data-magic]");
  let minDistance = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    const distance =
      Math.hypot(event.clientX - centerX, event.clientY - centerY) -
      Math.max(rect.width, rect.height) / 2;
    const effectiveDistance = Math.max(0, distance);
    if (effectiveDistance < minDistance) minDistance = effectiveDistance;
    let glowIntensity = 0;
    if (effectiveDistance <= proximity) {
      glowIntensity = 1;
    } else if (effectiveDistance <= fadeDistance) {
      glowIntensity =
        (fadeDistance - effectiveDistance) / (fadeDistance - proximity);
    }
    card.style.setProperty(
      "--glow-x",
      `${(((event.clientX - rect.left) / rect.width) * 100).toFixed(2)}%`,
    );
    card.style.setProperty(
      "--glow-y",
      `${(((event.clientY - rect.top) / rect.height) * 100).toFixed(2)}%`,
    );
    card.style.setProperty("--glow-intensity", glowIntensity.toString());
    card.style.setProperty("--glow-radius", `${radius}px`);
  }
  spotAnim.left(event.clientX);
  spotAnim.top(event.clientY);
  const targetOpacity =
    minDistance <= proximity
      ? maxOpacity
      : minDistance <= fadeDistance
        ? ((fadeDistance - minDistance) / (fadeDistance - proximity)) *
          maxOpacity
        : 0;
  spotAnim.opacity(targetOpacity);
}
function handleDocumentLeave(): void {
  const cards = document.querySelectorAll<HTMLElement>("[data-magic]");
  for (const card of cards) {
    card.style.setProperty("--glow-intensity", "0");
  }
  spotAnim?.opacity(0);
}
let activationToken = 0;
async function activate(): Promise<void> {
  if (spotlightEl) return;
  const token = ++activationToken;
  const settingsStore = useSettingsStore();
  const spot = document.createElement("div");
  spot.className = "magic-spotlight";
  spot.style.setProperty(
    "--glow-color",
    hexToRgbChannels(settingsStore.settings.magic.glowColor),
  );
  document.body.appendChild(spot);
  spotlightEl = spot;
  // animejs 体积不小，仅在首页且特效开启时才加载，避免拖慢首屏
  const { createAnimatable } = await import("animejs");
  if (token !== activationToken || spotlightEl !== spot) return;
  spotAnim = createAnimatable(spot, {
    left: { unit: "px", duration: 100, ease: "out(2)" },
    top: { unit: "px", duration: 100, ease: "out(2)" },
    opacity: { duration: 300, ease: "out(2)" },
  }) as unknown as {
    left: (v: number) => void;
    top: (v: number) => void;
    opacity: (v: number) => void;
    revert: () => void;
  };
  document.addEventListener("mousemove", handleDocumentMove, { passive: true });
  document.documentElement.addEventListener("mouseleave", handleDocumentLeave);
}
function deactivate(): void {
  activationToken++;
  if (!spotlightEl) return;
  document.removeEventListener("mousemove", handleDocumentMove);
  document.documentElement.removeEventListener(
    "mouseleave",
    handleDocumentLeave,
  );
  spotAnim?.revert();
  spotAnim = null;
  spotlightEl.remove();
  spotlightEl = null;
  const cards = document.querySelectorAll<HTMLElement>("[data-magic]");
  for (const card of cards) {
    card.style.setProperty("--glow-intensity", "0");
  }
}
export function useMagicSpotlight(): void {
  if (started) return;
  started = true;
  const settingsStore = useSettingsStore();
  const narrowMql = window.matchMedia(NARROW_MEDIA);
  const hoverNoneMql = window.matchMedia(HOVER_NONE_MEDIA);
  const isHomeRoute = (): boolean => router.currentRoute.value.path === "/home";
  const syncActivation = (): void => {
    const magic = settingsStore.settings.magic;
    const shouldActivate =
      magic.enabled &&
      magic.spotlight &&
      isHomeRoute() &&
      !narrowMql.matches &&
      !hoverNoneMql.matches;
    if (shouldActivate) {
      void activate();
      if (spotlightEl) {
        spotlightEl.style.setProperty(
          "--glow-color",
          hexToRgbChannels(magic.glowColor),
        );
      }
    } else {
      deactivate();
    }
  };
  watch(() => settingsStore.settings.magic, syncActivation, {
    immediate: true,
  });
  watch(
    () => router.currentRoute.value.path,
    (path, oldPath) => {
      if (path === oldPath) return;
      if (path === "/home" || oldPath === "/home") syncActivation();
    },
  );
}
