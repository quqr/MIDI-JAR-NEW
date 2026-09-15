export interface ISoundEngine {
  init(): Promise<void>;
  noteOn(midi: number, velocity: number): void;
  noteOff(midi: number): void;
  setSustain(enabled: boolean): void;
  allNotesOff(): void;
  dispose(): void;
  setVolume(v: number): void;
  setVelocitySensitivity(enabled: boolean): void;
  scheduleNote?(
    midi: number,
    velocity: number,
    when: number,
    duration: number,
  ): void;
  cancelScheduledNotes?(): void;
  getAudioNow?(): number | null;
}
