import type { FluidSimulationConfig } from "./FluidConfig";
export interface IFluidSimulation {
  splat(
    x: number,
    y: number,
    dx: number,
    dy: number,
    color: { r: number; g: number; b: number },
  ): void;
  multipleSplats(amount: number): void;
  update(): void;
  updateWithDt(dt: number): void;
  destroy(): void;
  start(): void;
  isInitialized(): boolean;
  updateConfig(config: Partial<FluidSimulationConfig>): void;
  getConfig(): FluidSimulationConfig;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  resize(): void;
}
