import { readonly, ref } from "vue";
import * as Tone from "tone";
import * as smplr from "smplr";
import { createLogger } from "@/utils/logger";
const logger = createLogger("AudioContextService");
let audioContext: BaseAudioContext | null = null;
let sharedLoader: smplr.SampleLoader | null = null;
let sharedScheduler: smplr.Scheduler | null = null;
const isInitialized = ref(false);
export function getAudioContext(): BaseAudioContext {
  return Tone.getContext().rawContext as unknown as BaseAudioContext;
}
export async function initializeAudioContext(): Promise<BaseAudioContext> {
  if (isInitialized.value && audioContext) {
    return audioContext;
  }
  await Tone.start();
  audioContext = getAudioContext();
  isInitialized.value = true;
  logger.info("[AudioContextService] Initialized (lazy)");
  return audioContext;
}
export function getLoader(ctx: BaseAudioContext): smplr.SampleLoader {
  if (!sharedLoader) {
    sharedLoader = smplr.SampleLoader(ctx, {
      storage: smplr.CacheStorage("midi-jar-sampler"),
    });
  }
  return sharedLoader;
}
export function getScheduler(ctx: BaseAudioContext): smplr.Scheduler {
  if (!sharedScheduler) {
    sharedScheduler = smplr.Scheduler(ctx, {
      lookaheadMs: 200,
      intervalMs: 50,
    });
  }
  return sharedScheduler;
}
export function resetLoader(): void {
  sharedLoader = null;
}
export function resetScheduler(): void {
  if (sharedScheduler) {
    try {
      sharedScheduler.stop();
    } catch (err) {
      logger.warn("[AudioContextService] scheduler stop error: %s", err);
    }
  }
  sharedScheduler = null;
}
export function disposeAudioContext(): void {
  resetScheduler();
  resetLoader();
  audioContext = null;
  isInitialized.value = false;
  logger.info("[AudioContextService] Disposed");
}
export const audioContextInitialized = readonly(isInitialized);
