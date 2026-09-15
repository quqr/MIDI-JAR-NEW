import { ref } from "vue";
import * as Tone from "tone";
import { isTauri } from "@/utils/tauri";
const audioReady = ref(false);
let listenerAttached = false;
export function ensureAudioReady(): void {
  if (audioReady.value) return;
  if (isTauri()) {
    Tone.start().then(() => {
      audioReady.value = true;
    });
    return;
  }
  if (Tone.context.state !== "suspended") {
    audioReady.value = true;
    return;
  }
  if (!listenerAttached) {
    listenerAttached = true;
    const startAudio = async () => {
      try {
        await Tone.start();
        audioReady.value = true;
      } catch {
      }
      document.removeEventListener("click", startAudio);
      document.removeEventListener("keydown", startAudio);
      document.removeEventListener("touchstart", startAudio);
    };
    document.addEventListener("click", startAudio, { once: true });
    document.addEventListener("keydown", startAudio, { once: true });
    document.addEventListener("touchstart", startAudio, { once: true });
  }
}
export function useAudioContext() {
  return {
    audioReady,
    ensureAudioReady,
  };
}
