import { ref, shallowRef, onUnmounted } from "vue";
import mcleod from "@audio/pitch-mcleod";
import { frequencyToMidi } from "../utils/pitchMath";
import type { PitchReading, PitchResult, TunerStatus } from "../types";
import { createLogger } from "@/utils/logger";
const logger = createLogger("usePitchDetector");
const DETECT_INTERVAL_MS = 40;
const WINDOW_SIZE = 4096;
const CLARITY_ENTER = 0.85;
const CLARITY_KEEP = 0.72;
const MAX_MISSED_FRAMES = 4;
const MEDIAN_WINDOW = 5;
const NOTE_HYSTERESIS_FRAMES = 3;
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
export function usePitchDetector() {
  const status = ref<TunerStatus>("idle");
  const errorKey = ref<string>("");
  const reading = shallowRef<PitchReading | null>(null);
  const analyserNode = shallowRef<AnalyserNode | null>(null);
  let stream: MediaStream | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let frameBuffer: Float32Array<ArrayBuffer> | null = null;
  let freqHistory: number[] = [];
  let stableMidi: number | null = null;
  let candidateMidi: number | null = null;
  let candidateCount = 0;
  let detected = false;
  let missedFrames = 0;
  function isListening(): boolean {
    return timer !== null;
  }
  function resetTracking(): void {
    freqHistory = [];
    stableMidi = null;
    candidateMidi = null;
    candidateCount = 0;
    detected = false;
    missedFrames = 0;
    reading.value = null;
  }
  function handleFrame(): void {
    if (!analyser || !frameBuffer) return;
    analyser.getFloatTimeDomainData(frameBuffer);
    const fs = analyser.context.sampleRate;
    const result: PitchResult | null = mcleod(frameBuffer, { fs });
    if (!result || result.clarity < (detected ? CLARITY_KEEP : CLARITY_ENTER)) {
      missedFrames += 1;
      if (detected && missedFrames < MAX_MISSED_FRAMES) {
        return;
      }
      detected = false;
      missedFrames = 0;
      freqHistory = [];
      reading.value = null;
      return;
    }
    missedFrames = 0;
    detected = true;
    freqHistory.push(result.freq);
    if (freqHistory.length > MEDIAN_WINDOW) freqHistory.shift();
    const smoothedFreq = median(freqHistory);
    const midi = Math.round(frequencyToMidi(smoothedFreq, getA4()));
    if (midi === stableMidi) {
      candidateMidi = null;
      candidateCount = 0;
    } else if (midi === candidateMidi) {
      candidateCount += 1;
    } else {
      candidateMidi = midi;
      candidateCount = 1;
    }
    if (candidateCount >= NOTE_HYSTERESIS_FRAMES || stableMidi === null) {
      stableMidi = midi;
      candidateMidi = null;
      candidateCount = 0;
    }
    const displayMidi = stableMidi ?? midi;
    reading.value = {
      freq: smoothedFreq,
      midi: displayMidi,
      clarity: result.clarity,
    };
  }
  let getA4: () => number = () => 440;
  async function start(a4Getter?: () => number): Promise<void> {
    if (isListening()) return;
    if (a4Getter) getA4 = a4Getter;
    status.value = "starting";
    errorKey.value = "";
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      const Tone = await import("tone");
      const ctx = Tone.getContext().rawContext as AudioContext;
      if (ctx.state === "suspended") await ctx.resume();
      source = ctx.createMediaStreamSource(stream);
      analyser = ctx.createAnalyser();
      analyser.fftSize = WINDOW_SIZE;
      analyser.smoothingTimeConstant = 0.75;
      source.connect(analyser);
      frameBuffer = new Float32Array(analyser.fftSize);
      analyserNode.value = analyser;
      resetTracking();
      timer = setInterval(handleFrame, DETECT_INTERVAL_MS);
      status.value = "listening";
      logger.info("音高检测已启动");
    } catch (err) {
      errorKey.value =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "tuner.errors.permission"
          : "tuner.errors.generic";
      status.value = "error";
      logger.error({ err }, "音高检测启动失败");
      cleanupNodes();
    }
  }
  function cleanupNodes(): void {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    source?.disconnect();
    source = null;
    analyser = null;
    analyserNode.value = null;
    frameBuffer = null;
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
  }
  function stop(): void {
    if (!isListening() && status.value === "idle") return;
    cleanupNodes();
    resetTracking();
    status.value = "idle";
    logger.info("音高检测已停止");
  }
  onUnmounted(stop);
  return { status, errorKey, reading, analyserNode, start, stop };
}
