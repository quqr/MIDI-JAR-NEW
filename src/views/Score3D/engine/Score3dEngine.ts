import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { RenderLoop } from "./RenderLoop";
import type { VisualStrategy } from "./VisualStrategy";
import { toHex6 } from "@/helpers/color";
import {
  BLOOM_RADIUS,
  BLOOM_STRENGTH,
  BLOOM_THRESHOLD,
  DEFAULT_CAMERA_OFFSET,
  DEFAULT_BACKGROUND,
  FOLLOW_TARGET_LERP,
} from "../constants";
export interface RendererLike {
  setPixelRatio(ratio: number): void;
  setSize(width: number, height: number): void;
  render(scene: THREE.Scene, camera: THREE.Camera): void;
  dispose(): void;
}
export type RendererFactory = (canvas: HTMLCanvasElement) => RendererLike;
export const defaultRendererFactory: RendererFactory = (canvas) =>
  new THREE.WebGLRenderer({ canvas, antialias: true });
const BACKGROUND_COLOR = DEFAULT_BACKGROUND;
export class Score3dEngine {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 3000);
  private readonly renderer: RendererLike;
  private readonly controls: OrbitControls;
  private loop: RenderLoop;
  private strategy: VisualStrategy | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private lastTime = 0;
  private disposed = false;
  private followSuspended = false;
  private readonly tmpTarget = new THREE.Vector3();
  frameCallback: (() => number) | null = null;
  constructor(
    canvas: HTMLCanvasElement,
    rendererFactory: RendererFactory = defaultRendererFactory,
  ) {
    this.renderer = rendererFactory(canvas);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.scene.background = new THREE.Color(BACKGROUND_COLOR);
    this.camera.position.set(
      DEFAULT_CAMERA_OFFSET.x,
      DEFAULT_CAMERA_OFFSET.y,
      DEFAULT_CAMERA_OFFSET.z,
    );
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxDistance = 600;
    this.controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.ROTATE,
      RIGHT: THREE.MOUSE.PAN,
    };
    canvas.addEventListener(
      "pointerdown",
      (e) => {
        if (e.button === 1) {
          this.controls.mouseButtons.MIDDLE = e.shiftKey
            ? THREE.MOUSE.PAN
            : THREE.MOUSE.ROTATE;
        }
      },
      true,
    );
    this.controls.addEventListener("start", () => {
      this.followSuspended = true;
    });
    this.controls.addEventListener("end", () => {
      this.followSuspended = false;
    });
    this.loop = new RenderLoop(() => this.renderOnce());
    if (this.renderer instanceof THREE.WebGLRenderer) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(1, 1),
        BLOOM_STRENGTH,
        BLOOM_RADIUS,
        BLOOM_THRESHOLD,
      );
      this.composer.addPass(this.bloomPass);
    }
  }
  setBackground(color: string): void {
    this.scene.background = new THREE.Color(toHex6(color));
  }
  setStrategy(strategy: VisualStrategy | null): void {
    if (this.strategy) {
      this.scene.remove(this.strategy.root);
      this.strategy.dispose();
    }
    this.strategy = strategy;
    if (strategy) {
      strategy.build();
      this.scene.add(strategy.root);
    }
  }
  renderOnce(): void {
    if (this.frameCallback) {
      this.lastTime = this.frameCallback();
    }
    this.strategy?.update(this.lastTime);
    const target = this.strategy?.getFollowTarget() ?? null;
    if (target && !this.followSuspended) {
      this.tmpTarget.set(target.x, target.y, target.z);
      this.controls.target.lerp(this.tmpTarget, FOLLOW_TARGET_LERP);
    }
    this.controls.update();
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }
  recenterToPlayhead(): void {
    const target = this.strategy?.getFollowTarget() ?? null;
    if (!target) return;
    this.followSuspended = false;
    this.controls.target.set(target.x, target.y, target.z);
    this.camera.position.set(
      target.x + DEFAULT_CAMERA_OFFSET.x,
      target.y + DEFAULT_CAMERA_OFFSET.y,
      target.z + DEFAULT_CAMERA_OFFSET.z,
    );
    this.controls.update();
  }
  start(): void {
    this.loop.start();
  }
  stop(): void {
    this.loop.stop();
  }
  resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  }
  setTrackVisible(trackIndex: number, visible: boolean): void {
    this.strategy?.setTrackVisible(trackIndex, visible);
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.stop();
    this.strategy?.dispose();
    this.strategy = null;
    this.controls.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
