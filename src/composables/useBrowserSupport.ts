import { ref } from "vue";
import { isTauri } from "@/utils/tauri";
type SupportLevel = "full" | "partial" | "none";
function detectSupportLevel(): SupportLevel {
  const ua = navigator.userAgent;
  if (
    /Edg\//.test(ua) ||
    (/Chrome\//.test(ua) && !/Chromium|OPR|Brave/.test(ua))
  ) {
    return "full";
  }
  if (/Chrome\//.test(ua)) {
    return "full";
  }
  if (/Firefox\//.test(ua)) {
    return "partial";
  }
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) {
    return "none";
  }
  return "none";
}
const isMidiSupported = ref(false);
const supportLevel = ref<SupportLevel>("none");
const showMidiWarning = ref(false);
let initialized = false;
function initBrowserSupport(): void {
  if (initialized) return;
  initialized = true;
  if (isTauri()) {
    isMidiSupported.value = true;
    supportLevel.value = "full";
    showMidiWarning.value = false;
    return;
  }
  isMidiSupported.value = "requestMIDIAccess" in navigator;
  supportLevel.value = detectSupportLevel();
  showMidiWarning.value = !isMidiSupported.value;
}
export function useBrowserSupport() {
  initBrowserSupport();
  return {
    isMidiSupported,
    supportLevel,
    showMidiWarning,
  };
}
