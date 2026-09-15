import type { Program, UniformMap } from "./GLUtils";
import type { FBO } from "./FramebufferManager";
export class FluidRenderer {
  constructor(private blit: (target: FBO | null, clear?: boolean) => void) {}
  executePass(
    program: Program,
    target: FBO | null,
    uniformSetter: (u: UniformMap) => void,
  ): number {
    const t0 = performance.now();
    program.bind();
    uniformSetter(program.uniforms);
    this.blit(target);
    return performance.now() - t0;
  }
  bind(program: Program): void {
    program.bind();
  }
  drawTo(target: FBO | null): void {
    this.blit(target);
  }
}
