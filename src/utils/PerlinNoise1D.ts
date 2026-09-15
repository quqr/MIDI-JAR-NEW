export class PerlinNoise1D {
  private permutation: Uint8Array;
  constructor(seed?: number) {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    if (seed !== undefined) {
      let s = seed;
      for (let i = 255; i > 0; i--) {
        s = (s * 16807 + 0) % 2147483647; // 经典 LCG
        const j = s % (i + 1);
        [p[i], p[j]] = [p[j], p[i]];
      }
    } else {
      for (let i = 255; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [p[i], p[j]] = [p[j], p[i]];
      }
    }
    this.permutation = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.permutation[i] = p[i & 255];
    }
  }
  noise(x: number): number {
    const xi = Math.floor(x) & 255;
    const xf = x - Math.floor(x);
    const u = xf * xf * (3 - 2 * xf); // 3t^2 - 2t^3
    const a = this.permutation[xi];
    const b = this.permutation[xi + 1];
    const gradA = this.permutation[a] / 128 - 1; // 映射到 [-1, 1]
    const gradB = this.permutation[b] / 128 - 1;
    return this.lerp(gradA, gradB, u);
  }
  private lerp(a: number, b: number, t: number): number {
    return a + t * (b - a);
  }
  generateNoise(length: number, step = 0.1): Float32Array {
    const result = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      result[i] = this.noise(i * step);
    }
    return result;
  }
}
