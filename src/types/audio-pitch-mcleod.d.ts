declare module "@audio/pitch-mcleod" {
  export interface McleodOptions {
    fs?: number;
    threshold?: number;
  }
  export default function mcleod(
    data: Float32Array | Float64Array,
    options?: McleodOptions,
  ): { freq: number; clarity: number } | null;
}
