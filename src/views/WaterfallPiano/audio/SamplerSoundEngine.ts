import { useSamplerStore } from "@/stores/sampler";
import { useSamplerService } from "@/composables/useSamplerService";
import type { ISoundEngine } from "./ISoundEngine";
export class SamplerSoundEngine implements ISoundEngine {
  private sustain = false;
  private sustainedNotes = new Set<number>();
  private heldNotes = new Map<number, number>();
  private initialized = false;
  async init(): Promise<void> {
    this.initialized = true;
  }
  noteOn(midi: number, velocity: number): void {
    if (!this.initialized) return;
    const store = useSamplerStore();
    if (!store.soundEnabled || !store.isReady) return;
    const count = this.heldNotes.get(midi) ?? 0;
    this.heldNotes.set(midi, count + 1);
    const service = useSamplerService();
    service.noteOn(midi, Math.round((velocity / 127) * 100));
  }
  noteOff(midi: number): void {
    if (!this.initialized) return;
    const count = this.heldNotes.get(midi) ?? 0;
    if (count <= 1) {
      this.heldNotes.delete(midi);
      if (!this.sustain) {
        const service = useSamplerService();
        service.noteOff(midi);
      } else {
        this.sustainedNotes.add(midi);
      }
    } else {
      this.heldNotes.set(midi, count - 1);
    }
  }
  setSustain(enabled: boolean): void {
    this.sustain = enabled;
    if (!enabled) {
      const service = useSamplerService();
      for (const midi of this.sustainedNotes) {
        if (!this.heldNotes.has(midi)) {
          service.noteOff(midi);
        }
      }
      this.sustainedNotes.clear();
    }
  }
  allNotesOff(): void {
    const service = useSamplerService();
    service.stopAllNotes();
    this.heldNotes.clear();
    this.sustainedNotes.clear();
  }
  private scheduledSeq = 0;
  private scheduledNotes: { stopId: string; startAt: number }[] = [];
  scheduleNote(
    midi: number,
    velocity: number,
    when: number,
    duration: number,
  ): void {
    if (!this.initialized) return;
    const store = useSamplerStore();
    if (!store.soundEnabled || !store.isReady) return;
    const service = useSamplerService();
    const stopId = `lookahead-${midi}-${++this.scheduledSeq}`;
    this.scheduledNotes.push({ stopId, startAt: when });
    if (this.scheduledNotes.length > 256) {
      const now = service.getAudioNow() ?? when;
      this.scheduledNotes = this.scheduledNotes.filter(
        (s) => s.startAt + duration > now - 1,
      );
    }
    service.scheduleNoteEvent({
      note: midi,
      velocity: Math.round((velocity / 127) * 100),
      time: when,
      duration,
      stopId,
    });
  }
  cancelScheduledNotes(): void {
    const service = useSamplerService();
    const now = service.getAudioNow();
    for (const s of this.scheduledNotes) {
      if (now == null || s.startAt > now) {
        service.stopByStopId(s.stopId, s.startAt);
      }
    }
    this.scheduledNotes = [];
  }
  getAudioNow(): number | null {
    return useSamplerService().getAudioNow();
  }
  dispose(): void {
    this.allNotesOff();
    this.initialized = false;
  }
  setVolume(_v: number): void {
  }
  setVelocitySensitivity(_enabled: boolean): void {
  }
}
