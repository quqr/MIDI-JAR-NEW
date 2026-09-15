import type * as THREE from "three";
import type { TrailPoint } from "../types";
export interface VisualStrategy {
  readonly name: string;
  readonly root: THREE.Object3D;
  build(): void;
  readonly ready: Promise<void>;
  update(time: number): void;
  getFollowTarget(): TrailPoint | null;
  setTrackVisible(trackIndex: number, visible: boolean): void;
  dispose(): void;
}
