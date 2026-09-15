import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ScorePrimitive } from "@/views/ScoreScroll/utils/primitives";
import { createLogger } from "@/utils/logger";
import {
  parseDToSubpaths,
  subpathsToShapes,
  tubeFromPolyline,
} from "./glyphSolid";
import { BallTracker } from "./BallTracker";
import type { VisualStrategy } from "./VisualStrategy";
import type {
  GlowParams,
  StaffBand,
  TimeXPoint,
  TrailPoint,
  VoiceEvent,
} from "../types";
import {
  GLYPH_CHUNK_PX,
  GLYPH_EXTRUDE_DEPTH,
  GLYPH_WORLD_SCALE,
  STROKE_THICKNESS_BOOST,
  GLOW_Z,
  TEXT_PLANE_MAX,
  isStaffLinePrim,
  trackColor,
} from "../constants";
const logger = createLogger("Score3D/GlyphScene");
export interface GlyphSceneInput {
  prims: readonly ScorePrimitive[];
  bands: readonly StaffBand[];
  noteX: readonly TimeXPoint[];
  voiceEvents: readonly VoiceEvent[];
  glow: GlowParams;
}
interface ChunkGroup {
  chunk: number;
  trackIndex: number;
  isStaffLine: boolean;
  x0: number;
  x1: number;
  shapes: THREE.Shape[];
  tubes: { pts: number[]; radius: number }[];
  boxes: { cx: number; cy: number; w: number; h: number }[];
  material: THREE.MeshStandardMaterial | null;
  mesh: THREE.Mesh | null;
}
export class GlyphSceneStrategy implements VisualStrategy {
  readonly name = "glyph";
  readonly root: THREE.Group = new THREE.Group();
  ready: Promise<void> = Promise.resolve();
  private readonly inputPrims: readonly ScorePrimitive[];
  private readonly groups: ChunkGroup[] = [];
  private readonly bands: StaffBand[];
  private readonly noteX: readonly TimeXPoint[];
  private readonly glow: GlowParams;
  private readonly ballTracker: BallTracker;
  private readonly glowLight: THREE.PointLight;
  private readonly disposables: (
    | THREE.BufferGeometry
    | THREE.Material
    | THREE.Texture
  )[] = [];
  private fallbackPoint: TrailPoint = { x: 0, y: 0, z: GLOW_Z };
  private readonly tmpLocal = { x: 0, y: 0, z: 0 };
  constructor(input: GlyphSceneInput) {
    this.inputPrims = input.prims;
    this.bands = [...input.bands].sort((a, b) => a.yTop - b.yTop);
    this.noteX = input.noteX;
    this.glow = input.glow;
    this.ballTracker = new BallTracker(input.voiceEvents);
    this.root.rotation.x = -Math.PI / 2;
    this.glowLight = new THREE.PointLight(0xffffff, 2, 80, 1.6);
    this.glowLight.position.z = GLOW_Z + 1;
  }
  build(): void {
    this.root.add(this.glowLight, this.ballTracker.root);
    this.ready = this.buildAsync();
  }
  private async buildAsync(): Promise<void> {
    this.logPrimStats();
    const groups = this.partition();
    this.groups.push(...groups);
    for (let i = 0; i < groups.length; i += 2) {
      for (let k = i; k < Math.min(i + 2, groups.length); k++) {
        this.buildGroup(groups[k]);
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await this.buildTextPlanes();
  }
  private logPrimStats(): void {
    let fill = 0;
    let strokeOnly = 0;
    let staffLines = 0;
    let texts = 0;
    let maxStrokeW = 0;
    for (const p of this.inputPrims) {
      if (p.kind === "text") {
        texts++;
        continue;
      }
      if (isStaffLinePrim(p.w, p.h)) staffLines++;
      if (p.fill != null) fill++;
      else if (p.stroke != null) {
        strokeOnly++;
        maxStrokeW = Math.max(maxStrokeW, p.strokeWidth);
      }
    }
    logger.info(
      `图元构成: 总=${this.inputPrims.length} 填充=${fill} 纯描边=${strokeOnly}(最大线宽${maxStrokeW.toFixed(1)}px) 谱线=${staffLines} 文本=${texts}`,
    );
  }
  private partition(): ChunkGroup[] {
    const map = new Map<string, ChunkGroup>();
    const groups: ChunkGroup[] = [];
    const groupOf = (
      chunk: number,
      trackIndex: number,
      isStaffLine: boolean,
    ): ChunkGroup => {
      const key = `${chunk}:${trackIndex}:${isStaffLine ? 1 : 0}`;
      let g = map.get(key);
      if (!g) {
        g = {
          chunk,
          trackIndex,
          isStaffLine,
          x0: Infinity,
          x1: -Infinity,
          shapes: [],
          tubes: [],
          boxes: [],
          material: null,
          mesh: null,
        };
        map.set(key, g);
        groups.push(g);
      }
      return g;
    };
    for (const prim of this.inputPrims) {
      const cx = prim.x + prim.w / 2;
      const cy = prim.y + prim.h / 2;
      const chunk = Math.floor(prim.x / GLYPH_CHUNK_PX);
      const trackIndex = this.trackOfPoint(cy, cx);
      if (prim.kind === "text") continue; // 文字走贴面网格，另行构建
      const g = groupOf(chunk, trackIndex, isStaffLinePrim(prim.w, prim.h));
      g.x0 = Math.min(g.x0, prim.x);
      g.x1 = Math.max(g.x1, prim.x + prim.w);
      if (prim.kind === "path") {
        const strokeOnly = prim.fill == null && prim.stroke != null;
        if (strokeOnly) {
          const radius =
            Math.max(prim.strokeWidth, 2) *
            0.5 *
            GLYPH_WORLD_SCALE *
            STROKE_THICKNESS_BOOST;
          if (prim.w < GLYPH_CHUNK_PX * 4) {
            for (const pts of this.polylineOfD(prim.d)) {
              g.tubes.push({ pts, radius });
            }
          } else {
            const thickness = prim.strokeWidth * STROKE_THICKNESS_BOOST;
            const horizontal = prim.h <= prim.w;
            g.boxes.push({
              cx,
              cy,
              w: horizontal ? prim.w : thickness,
              h: horizontal ? thickness : prim.h,
            });
          }
        } else {
          this.pushShapes(g, prim.d);
        }
      }
    }
    return groups;
  }
  private buildGroup(g: ChunkGroup): void {
    const geoms: THREE.BufferGeometry[] = [];
    if (g.shapes.length > 0) {
      const geo = new THREE.ExtrudeGeometry(g.shapes, {
        depth: GLYPH_EXTRUDE_DEPTH,
        bevelEnabled: false,
        curveSegments: 1,
      });
      geo.scale(GLYPH_WORLD_SCALE, GLYPH_WORLD_SCALE, 1);
      geoms.push(geo);
    }
    for (const tube of g.tubes) {
      const geo = tubeFromPolyline(
        tube.pts,
        GLYPH_WORLD_SCALE,
        tube.radius,
        GLYPH_EXTRUDE_DEPTH / 2,
      );
      if (geo) geoms.push(geo);
    }
    for (const b of g.boxes) {
      const geo = new THREE.BoxGeometry(
        b.w * GLYPH_WORLD_SCALE,
        b.h * GLYPH_WORLD_SCALE,
        GLYPH_EXTRUDE_DEPTH,
      );
      geo.translate(
        b.cx * GLYPH_WORLD_SCALE,
        -b.cy * GLYPH_WORLD_SCALE,
        GLYPH_EXTRUDE_DEPTH / 2,
      );
      geoms.push(geo);
    }
    if (geoms.length === 0) return;
    const flat = geoms.map((geo) => (geo.index ? geo.toNonIndexed() : geo));
    const merged = flat.length === 1 ? flat[0] : mergeGeometries(flat, false);
    for (const geo of geoms) if (geo !== merged) geo.dispose();
    for (const geo of flat) {
      if (geo !== merged && !geoms.includes(geo)) geo.dispose();
    }
    if (!merged) return;
    const isGuide = g.isStaffLine;
    const color = isGuide
      ? "#8a93a6"
      : g.trackIndex >= 0
        ? trackColor(g.trackIndex)
        : "#c8cdd8";
    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.1,
      emissive: color,
      emissiveIntensity: isGuide ? 0.5 : 0.08,
    });
    const mesh = new THREE.Mesh(merged, material);
    mesh.userData.trackIndex = g.trackIndex;
    mesh.visible = true; // 初次全部可见，显隐由 setTrackVisible 接管
    g.material = material;
    g.mesh = mesh;
    this.disposables.push(merged, material);
    this.root.add(mesh);
  }
  private async buildTextPlanes(): Promise<void> {
    let count = 0;
    for (const prim of this.inputPrims) {
      if (prim.kind !== "text") continue;
      if (count++ >= TEXT_PLANE_MAX) break;
      const canvas = document.createElement("canvas");
      const w = Math.max(2, Math.ceil(prim.w));
      const h = Math.max(2, Math.ceil(prim.h));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) continue;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = prim.fill ?? "#1e293b";
      ctx.textBaseline = "alphabetic";
      ctx.textAlign = "left";
      ctx.font =
        `${prim.fontStyle} ${prim.fontWeight} ${prim.fontSizePx}px ${prim.fontFamily}`.trim();
      ctx.fillText(prim.text, 0, h * 0.95);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const geo = new THREE.PlaneGeometry(
        prim.w * GLYPH_WORLD_SCALE,
        prim.h * GLYPH_WORLD_SCALE,
      );
      const material = new THREE.MeshBasicMaterial({
        map: texture,
        transparent: true,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, material);
      const cx = (prim.x + prim.w / 2) * GLYPH_WORLD_SCALE;
      const cy = -(prim.y + prim.h / 2) * GLYPH_WORLD_SCALE;
      mesh.position.set(cx, cy, GLYPH_EXTRUDE_DEPTH + 0.02);
      this.disposables.push(geo, material, texture);
      this.root.add(mesh);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  update(time: number): void {
    const x = this.timeToX(time);
    this.ballTracker.update(time);
    const main = this.ballTracker.getMainBallPoint(this.tmpLocal);
    if (main) {
      this.fallbackPoint.x = this.tmpLocal.x;
      this.fallbackPoint.y = this.tmpLocal.z;
      this.fallbackPoint.z = -this.tmpLocal.y;
      this.glowLight.position.set(
        this.tmpLocal.x,
        this.tmpLocal.y,
        this.tmpLocal.z + 1,
      );
    }
    const { peakIntensity } = this.glow;
    for (const g of this.groups) {
      if (!g.material || g.isStaffLine) continue;
      const hit = x >= g.x0 - 40 && x <= g.x1 + 40;
      g.material.emissiveIntensity = hit ? peakIntensity * 0.35 : 0.08;
    }
  }
  getFollowTarget(): TrailPoint | null {
    return this.fallbackPoint;
  }
  setTrackVisible(trackIndex: number, visible: boolean): void {
    for (const g of this.groups) {
      if (g.trackIndex === trackIndex && g.mesh) {
        g.mesh.visible = visible;
      }
    }
  }
  dispose(): void {
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.groups.length = 0;
    this.ballTracker.dispose();
    this.root.clear();
  }
  private trackOfPoint(y: number, x: number): number {
    let best: StaffBand | null = null;
    let bestDist = Infinity;
    for (const b of this.bands) {
      if (y >= b.yTop && y <= b.yBottom && x >= b.x0 - 40 && x <= b.x1 + 40) {
        return b.trackIndex;
      }
      const c = (b.yTop + b.yBottom) / 2;
      const d = Math.abs(c - y);
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
    return best?.trackIndex ?? 0;
  }
  private polylineOfD(d: string): number[][] {
    const subpaths = parseDToSubpaths(d);
    return subpaths.map((s) => s.pts);
  }
  private pushShapes(g: ChunkGroup, d: string): void {
    const subpaths = parseDToSubpaths(d);
    if (subpaths.length === 0) return;
    const shapes = subpathsToShapes(subpaths);
    g.shapes.push(...shapes);
  }
  private timeToX(t: number): number {
    const list = this.noteX;
    if (list.length === 0) return 0;
    if (t <= list[0].t) return list[0].x;
    const last = list[list.length - 1];
    if (t >= last.t) return last.x;
    let lo = 0;
    let hi = list.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].t <= t) lo = mid;
      else hi = mid;
    }
    const a = list[lo];
    const b = list[hi];
    const span = b.t - a.t;
    const f = span > 1e-9 ? (t - a.t) / span : 0;
    return a.x + (b.x - a.x) * f;
  }
}
