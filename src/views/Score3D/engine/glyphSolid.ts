import * as THREE from "three";
const TOKEN_RE = /[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:e[-+]?\d+)?/g;
interface FlatSubpath {
  pts: number[];
  closed: boolean;
}
const CURVE_SEGMENTS = 8;
const ARC_SEGMENTS = 6;
function flattenCubic(
  out: number[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
): void {
  for (let i = 1; i <= CURVE_SEGMENTS; i++) {
    const t = i / CURVE_SEGMENTS;
    const mt = 1 - t;
    const a = mt * mt * mt;
    const b = 3 * mt * mt * t;
    const c = 3 * mt * t * t;
    const d = t * t * t;
    out.push(
      a * x0 + b * x1 + c * x2 + d * x3,
      a * y0 + b * y1 + c * y2 + d * y3,
    );
  }
}
function flattenArc(
  out: number[],
  x0: number,
  y0: number,
  rx: number,
  ry: number,
  angleDeg: number,
  largeArc: number,
  sweep: number,
  x: number,
  y: number,
): void {
  const phi = (angleDeg * Math.PI) / 180;
  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const dx2 = (x0 - x) / 2;
  const dy2 = (y0 - y) / 2;
  const x1p = cosPhi * dx2 + sinPhi * dy2;
  const y1p = -sinPhi * dx2 + cosPhi * dy2;
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const lambda = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lambda > 1) {
    const s = Math.sqrt(lambda);
    rx *= s;
    ry *= s;
  }
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  const sign = largeArc === sweep ? -1 : 1;
  const den = rx2 * y1p * y1p + ry2 * x1p * x1p;
  const co = sign * Math.sqrt(Math.max(0, (rx2 * ry2) / den - 1));
  const cxp = (co * rx * y1p) / ry;
  const cyp = (-co * ry * x1p) / rx;
  const cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) / 2;
  const cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) / 2;
  const theta1 = Math.atan2((y1p - cyp) / ry, (x1p - cxp) / rx);
  const theta2 = Math.atan2((-y1p - cyp) / ry, (-x1p - cxp) / rx);
  let delta = theta2 - theta1;
  if (sweep === 0 && delta > 0) delta -= Math.PI * 2;
  if (sweep === 1 && delta < 0) delta += Math.PI * 2;
  const segments = Math.max(
    1,
    Math.ceil((Math.abs(delta) / (Math.PI * 2)) * ARC_SEGMENTS * 2),
  );
  for (let i = 1; i <= segments; i++) {
    const t = theta1 + (delta * i) / segments;
    const px = cx + rx * Math.cos(t) * cosPhi - ry * Math.sin(t) * sinPhi;
    const py = cy + rx * Math.cos(t) * sinPhi + ry * Math.sin(t) * cosPhi;
    out.push(px, py);
  }
}
export function parseDToSubpaths(d: string): FlatSubpath[] {
  const tokens = d.match(TOKEN_RE);
  if (!tokens) return [];
  const subpaths: FlatSubpath[] = [];
  let cur: number[] = [];
  let cx = 0;
  let cy = 0;
  let startX = 0;
  let startY = 0;
  let prevCtrlX = 0;
  let prevCtrlY = 0;
  let prevCmd = "";
  let i = 0;
  const num = (): number => (i < tokens.length ? Number(tokens[i++]) : 0);
  const pushPoint = (x: number, y: number): void => {
    cur.push(x, y);
  };
  const finishSubpath = (closed: boolean): void => {
    if (cur.length >= 4) subpaths.push({ pts: cur, closed });
    cur = [];
  };
  while (i < tokens.length) {
    const t = tokens[i];
    if (!/[MmLlHhVvCcSsQqTtAaZz]/.test(t)) {
      i++;
      const x = num() + cx;
      const y = num() + cy;
      pushPoint(x, y);
      cx = x;
      cy = y;
      continue;
    }
    i++;
    const rel = t === t.toLowerCase();
    const cmd = t.toUpperCase();
    if (cmd === "M") {
      let first = true;
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        if (first) {
          finishSubpath(false);
          startX = x;
          startY = y;
          cx = x;
          cy = y;
          pushPoint(x, y);
          first = false;
        } else {
          pushPoint(x, y);
          cx = x;
          cy = y;
        }
      }
    } else if (cmd === "L") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        cx = num() + (rel ? cx : 0);
        cy = num() + (rel ? cy : 0);
        pushPoint(cx, cy);
      }
    } else if (cmd === "H") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        cx = num() + (rel ? cx : 0);
        pushPoint(cx, cy);
      }
    } else if (cmd === "V") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        cy = num() + (rel ? cy : 0);
        pushPoint(cx, cy);
      }
    } else if (cmd === "C") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const x1 = num() + (rel ? cx : 0);
        const y1 = num() + (rel ? cy : 0);
        const x2 = num() + (rel ? cx : 0);
        const y2 = num() + (rel ? cy : 0);
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        flattenCubic(cur, cx, cy, x1, y1, x2, y2, x, y);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x;
        cy = y;
      }
    } else if (cmd === "S") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const rx = prevCmd === "C" || prevCmd === "S";
        const x1 = rx ? 2 * cx - prevCtrlX : cx;
        const y1 = rx ? 2 * cy - prevCtrlY : cy;
        const x2 = num() + (rel ? cx : 0);
        const y2 = num() + (rel ? cy : 0);
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        flattenCubic(cur, cx, cy, x1, y1, x2, y2, x, y);
        prevCtrlX = x2;
        prevCtrlY = y2;
        cx = x;
        cy = y;
      }
    } else if (cmd === "Q") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const x1 = num() + (rel ? cx : 0);
        const y1 = num() + (rel ? cy : 0);
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        const cx1 = cx + (2 / 3) * (x1 - cx);
        const cy1 = cy + (2 / 3) * (y1 - cy);
        const cx2 = x + (2 / 3) * (x1 - x);
        const cy2 = y + (2 / 3) * (y1 - y);
        flattenCubic(cur, cx, cy, cx1, cy1, cx2, cy2, x, y);
        prevCtrlX = x1;
        prevCtrlY = y1;
        cx = x;
        cy = y;
      }
    } else if (cmd === "T") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const rx = prevCmd === "Q" || prevCmd === "T";
        const x1 = rx ? 2 * cx - prevCtrlX : cx;
        const y1 = rx ? 2 * cy - prevCtrlY : cy;
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        const cx1 = cx + (2 / 3) * (x1 - cx);
        const cy1 = cy + (2 / 3) * (y1 - cy);
        const cx2 = x + (2 / 3) * (x1 - x);
        const cy2 = y + (2 / 3) * (y1 - y);
        flattenCubic(cur, cx, cy, cx1, cy1, cx2, cy2, x, y);
        prevCtrlX = x1;
        prevCtrlY = y1;
        cx = x;
        cy = y;
      }
    } else if (cmd === "A") {
      while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i])) {
        const rx = num();
        const ry = num();
        const rot = num();
        const large = num();
        const sweep = num();
        const x = num() + (rel ? cx : 0);
        const y = num() + (rel ? cy : 0);
        if (rx > 0 && ry > 0) {
          flattenArc(cur, cx, cy, rx, ry, rot, large, sweep, x, y);
        } else {
          pushPoint(x, y);
        }
        cx = x;
        cy = y;
      }
    } else if (cmd === "Z") {
      if (cur.length >= 2) {
        pushPoint(startX, startY);
      }
      finishSubpath(true);
      cx = startX;
      cy = startY;
    }
    prevCmd = cmd;
  }
  finishSubpath(false);
  return subpaths;
}
function pointInPolygon(pts: number[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    const xi = pts[i];
    const yi = pts[i + 1];
    const xj = pts[j];
    const yj = pts[j + 1];
    if (
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi - 1e-9
    ) {
      inside = !inside;
    }
  }
  return inside;
}
export function subpathsToShapes(subpaths: FlatSubpath[]): THREE.Shape[] {
  const usable = subpaths.filter((s) => s.pts.length >= 6);
  if (usable.length === 0) return [];
  const boxes = usable.map((s) => {
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < s.pts.length; k += 2) {
      x0 = Math.min(x0, s.pts[k]);
      x1 = Math.max(x1, s.pts[k]);
      y0 = Math.min(y0, s.pts[k + 1]);
      y1 = Math.max(y1, s.pts[k + 1]);
    }
    return { x0, y0, x1, y1 };
  });
  const probes = usable.map((s) => {
    const midX = s.pts[s.pts.length / 2] ?? s.pts[0];
    const midY = s.pts[s.pts.length / 2 + 1] ?? s.pts[1];
    return { x: s.pts[0], y: s.pts[1], mx: midX, my: midY };
  });
  const depth = new Array<number>(usable.length).fill(0);
  const parent = new Array<number>(usable.length).fill(-1);
  for (let a = 0; a < usable.length; a++) {
    const pa = probes[a];
    for (let b = 0; b < usable.length; b++) {
      if (a === b) continue;
      const bb = boxes[b];
      if (pa.x < bb.x0 || pa.x > bb.x1 || pa.y < bb.y0 || pa.y > bb.y1) {
        continue;
      }
      const pb = usable[b].pts;
      if (pointInPolygon(pb, pa.x, pa.y) || pointInPolygon(pb, pa.mx, pa.my)) {
        depth[a]++;
        if (parent[a] === -1 || areaOf(boxes[parent[a]]) > areaOf(boxes[b])) {
          parent[a] = b;
        }
      }
    }
  }
  const shapes: THREE.Shape[] = [];
  const shapeByIndex = new Map<number, THREE.Shape>();
  const holesByParent = new Map<number, THREE.Path[]>();
  for (let a = 0; a < usable.length; a++) {
    if (depth[a] % 2 === 0) {
      const shape = shapeFromPoints(usable[a].pts);
      shapes.push(shape);
      shapeByIndex.set(a, shape);
    } else {
      const hole = pathFromPoints(usable[a].pts);
      const p = parent[a];
      const list = holesByParent.get(p);
      if (list) list.push(hole);
      else holesByParent.set(p, [hole]);
    }
  }
  for (const [idx, holes] of holesByParent) {
    let target = idx;
    while (target !== -1 && depth[target] % 2 !== 0) {
      target = parent[target];
    }
    if (target === -1) continue;
    const shape = shapeByIndex.get(target);
    if (shape) shape.holes.push(...holes);
  }
  return shapes;
}
function areaOf(b: { x0: number; y0: number; x1: number; y1: number }): number {
  return (b.x1 - b.x0) * (b.y1 - b.y0);
}
function shapeFromPoints(pts: number[]): THREE.Shape {
  const v: THREE.Vector2[] = [];
  for (let k = 0; k < pts.length; k += 2) {
    v.push(new THREE.Vector2(pts[k], -pts[k + 1]));
  }
  return new THREE.Shape(v);
}
function pathFromPoints(pts: number[]): THREE.Path {
  const v: THREE.Vector2[] = [];
  for (let k = 0; k < pts.length; k += 2) {
    v.push(new THREE.Vector2(pts[k], -pts[k + 1]));
  }
  return new THREE.Path(v);
}
export function tubeFromPolyline(
  pts: number[],
  scale: number,
  radiusWorld: number,
  zWorld: number,
): THREE.TubeGeometry | null {
  const points: THREE.Vector3[] = [];
  for (let k = 0; k < pts.length; k += 2) {
    points.push(new THREE.Vector3(pts[k] * scale, -pts[k + 1] * scale, zWorld));
  }
  if (points.length < 2) return null;
  const deduped: THREE.Vector3[] = [points[0]];
  for (let k = 1; k < points.length; k++) {
    if (points[k].distanceToSquared(deduped[deduped.length - 1]) > 1e-10) {
      deduped.push(points[k]);
    }
  }
  if (deduped.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(deduped, false, "catmullrom", 0.5);
  return new THREE.TubeGeometry(
    curve,
    Math.min(64, deduped.length * 4),
    radiusWorld,
    6,
    false,
  );
}
