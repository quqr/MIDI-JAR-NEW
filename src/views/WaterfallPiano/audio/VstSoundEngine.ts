import { useVstStore } from "@/stores/vst";
import { useVstAudio } from "@/composables/useVstAudio";
import type { ISoundEngine } from "./ISoundEngine";
export class VstSoundEngine implements ISoundEngine {
  private sustain = false;
  private sustainedNotes = new Set<number>();
  private heldNotes = new Map<number, number>();
  private initialized = false;
  async init(): Promise<void> {
    this.initialized = true;
  }
  private canPlay(): boolean {
    const store = useVstStore();
    return this.initialized && store.soundEnabled && store.canSound;
  }
  noteOn(midi: number, velocity: number): void {
    if (!this.canPlay()) return;
    const count = this.heldNotes.get(midi) ?? 0;
    this.heldNotes.set(midi, count + 1);
    const service = useVstAudio();
    service.noteOn(midi, Math.round((velocity / 127) * 100));
  }
  noteOff(midi: number): void {
    if (!this.initialized) return;
    const count = this.heldNotes.get(midi) ?? 0;
    if (count <= 1) {
      this.heldNotes.delete(midi);
      if (!this.sustain) {
        const service = useVstAudio();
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
      const service = useVstAudio();
      for (const midi of this.sustainedNotes) {
        if (!this.heldNotes.has(midi)) {
          service.noteOff(midi);
        }
      }
      this.sustainedNotes.clear();
    }
  }
  allNotesOff(): void {
    const service = useVstAudio();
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
    if (!this.canPlay()) return;
    const service = useVstAudio();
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
    const service = useVstAudio();
    const now = service.getAudioNow();
    for (const s of this.scheduledNotes) {
      if (now == null || s.startAt > now) {
        service.stopByStopId(s.stopId, s.startAt);
      }
    }
    this.scheduledNotes = [];
  }
  getAudioNow(): number | null {
    return useVstAudio().getAudioNow();
  }
  dispose(): void {
    this.allNotesOff();
    this.initialized = false;
  }
  setVolume(_v: number): void {}
  setVelocitySensitivity(_enabled: boolean): void {}
}
