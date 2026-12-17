import { ref } from "vue";
import { isTauri } from "@/utils/tauri";
const audioReady = ref(false);
let listenerAttached = false;

async function startTone(): Promise<void> {
  const Tone = await import("tone");
  await Tone.start();
}

function removeGestureListeners(startAudio: () => void): void {
  document.removeEventListener("click", startAudio);
  document.removeEventListener("keydown", startAudio);
  document.removeEventListener("touchstart", startAudio);
}

export function ensureAudioReady(): void {
  if (audioReady.value) return;
  if (isTauri()) {
    void startTone()
      .then(() => {
        audioReady.value = true;
      })
      .catch(() => {});
    return;
  }
  if (!listenerAttached) {
    listenerAttached = true;
    const startAudio = () => {
      if (audioReady.value) return;
      void startTone()
        .then(() => {
          audioReady.value = true;
          removeGestureListeners(startAudio);
        })
        .catch(() => {});
    };
    document.addEventListener("click", startAudio, { once: true });
    document.addEventListener("keydown", startAudio, { once: true });
    document.addEventListener("touchstart", startAudio, { once: true });
  }
}
