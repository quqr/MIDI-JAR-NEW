import { createLogger } from "@/utils/logger";
const logger = createLogger("PlayerStateMachine");
export type PlayerState =
  | "idle"
  | "loading"
  | "ready"
  | "playing"
  | "paused"
  | "recording"
  | "error";
export type StateChangeListener = (newState: PlayerState) => void;
const ALLOWED_TRANSITIONS: Record<PlayerState, PlayerState[]> = {
  idle: ["loading", "recording"],
  loading: ["ready", "error"],
  ready: ["playing", "recording", "loading"],
  playing: ["paused", "ready", "error"], // playing → ready（停止）
  paused: ["playing", "ready", "error"], // paused → ready（停止）
  recording: ["idle", "ready", "error"], // recording → ready（停止录制后回放）
  error: ["idle"],
};
export class PlayerStateMachine {
  private state: PlayerState = "idle";
  private listeners: Set<StateChangeListener> = new Set();
  getState(): PlayerState {
    return this.state;
  }
  canTransition(from: PlayerState, to: PlayerState): boolean {
    return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
  }
  setState(newState: PlayerState): boolean {
    if (!this.canTransition(this.state, newState)) {
      logger.warn(`Invalid transition: ${this.state} → ${newState}`);
      return false;
    }
    const oldState = this.state;
    this.state = newState;
    logger.info(`State changed: ${oldState} → ${newState}`);
    this.listeners.forEach((fn) => fn(newState));
    return true;
  }
  onStateChange(listener: StateChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  is(state: PlayerState): boolean {
    return this.state === state;
  }
  isAny(...states: PlayerState[]): boolean {
    return states.includes(this.state);
  }
  get isPlaying(): boolean {
    return this.state === "playing";
  }
  get isPaused(): boolean {
    return this.state === "paused";
  }
  get isRecording(): boolean {
    return this.state === "recording";
  }
  get isError(): boolean {
    return this.state === "error";
  }
  get canLoadFile(): boolean {
    return this.isAny("idle", "ready");
  }
  get canPlay(): boolean {
    return this.isAny("ready", "paused");
  }
  get canPause(): boolean {
    return this.state === "playing";
  }
  get canStop(): boolean {
    return this.isAny("playing", "paused");
  }
  get canSwitchMode(): boolean {
    return this.isAny("idle", "ready");
  }
}
