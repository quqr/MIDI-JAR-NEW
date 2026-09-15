import type { Program } from "./GLUtils";
export interface ShaderLibrary {
  copy: Program;
  clear: Program;
  splat: Program;
  advection: Program;
  divergence: Program;
  curl: Program;
  vorticity: Program;
  pressure: Program;
  gradientSubtract: Program;
}
