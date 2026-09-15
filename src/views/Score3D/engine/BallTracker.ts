import * as THREE from "three";
import type { VoiceEvent } from "../types";
import {
  BALL_EMISSIVE_INTENSITY,
  BALL_HOP_HEIGHT,
  BALL_HOP_SECONDS,
  BALL_IDLE_BOUNCE,
  BALL_MAX_HOPS,
  BALL_MERGE_FADE,
  BALL_RADIUS,
  BALL_TRAIL_OPACITY,
  BALL_TRAIL_POINTS,
  GLYPH_WORLD_SCALE,
  GLOW_Z,
  trackColor,
} from "../constants";
interface BallFlight {
  from: THREE.Vector3;
  to: THREE.Vector3;
  t0: number;
  t1: number;
  merging: boolean;
  hops: number;
}
interface Ball {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  slot: number;
  flight: BallFlight | null;
  trail: THREE.Line;
  trailGeo: THREE.BufferGeometry;
  trailMaterial: THREE.LineBasicMaterial;
  trailPts: THREE.Vector3[];
}
interface TrackState {
  trackIndex: number;
  events: VoiceEvent[];
  balls: Ball[];
  k: number;
}
const LAST_HOLD_SECONDS = 1;
function toWorld(x: number, y: number): THREE.Vector3 {
  return new THREE.Vector3(
    x * GLYPH_WORLD_SCALE,
    -y * GLYPH_WORLD_SCALE,
    GLOW_Z,
  );
}
export class BallTracker {
  readonly root: THREE.Group = new THREE.Group();
  private readonly tracks: TrackState[] = [];
  private readonly geometry: THREE.SphereGeometry;
  private readonly disposables: (THREE.BufferGeometry | THREE.Material)[] = [];
  constructor(events: readonly VoiceEvent[]) {
    this.geometry = new THREE.SphereGeometry(BALL_RADIUS, 20, 14);
    this.disposables.push(this.geometry);
    const byTrack = new Map<number, VoiceEvent[]>();
    for (const e of events) {
      let list = byTrack.get(e.trackIndex);
      if (!list) {
        list = [];
        byTrack.set(e.trackIndex, list);
      }
      list.push(e);
    }
    for (const [trackIndex, list] of byTrack) {
      list.sort((a, b) => a.t - b.t);
      this.tracks.push({ trackIndex, events: list, balls: [], k: -1 });
    }
    this.tracks.sort((a, b) => a.trackIndex - b.trackIndex);
  }
  update(time: number): void {
    for (const track of this.tracks) {
      const k = this.eventIndexAt(track, time);
      if (k !== track.k) {
        this.transition(track, k);
        track.k = k;
      }
      this.animate(track, time);
    }
  }
  getMainBallPoint(out: { x: number; y: number; z: number }): boolean {
    const track = this.tracks[0];
    const ball = track?.balls.find((b) => !b.flight?.merging);
    if (!ball || track.k < 0) return false;
    const p = ball.mesh.position;
    out.x = p.x;
    out.y = p.y;
    out.z = p.z;
    return true;
  }
  dispose(): void {
    for (const track of this.tracks) {
      for (const ball of track.balls) {
        ball.material.dispose();
      }
      track.balls.length = 0;
    }
    for (const d of this.disposables) d.dispose();
    this.disposables.length = 0;
    this.root.clear();
  }
  private eventIndexAt(track: TrackState, time: number): number {
    const events = track.events;
    let lo = 0;
    let hi = events.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].t <= time) {
        found = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found;
  }
  private transition(track: TrackState, k: number): void {
    if (k < 0) {
      for (const ball of track.balls) this.removeBall(track, ball);
      track.balls.length = 0;
      return;
    }
    const cur = track.events[k];
    const targets = cur.notes.map((n) => toWorld(n.x, n.y));
    const segEnd = this.segmentEnd(track, k);
    for (let i = track.balls.length - 1; i >= 0; i--) {
      const ball = track.balls[i];
      if (ball.flight?.merging) {
        this.removeBall(track, ball);
        continue;
      }
      if (ball.flight) {
        ball.mesh.position.copy(ball.flight.to);
        this.clearFlight(ball);
      }
    }
    if (track.balls.length === 0) {
      for (let i = 0; i < targets.length; i++) {
        const ball = this.createBall(track, i);
        ball.mesh.position.copy(targets[i]);
        ball.slot = i;
        this.resetTrail(ball);
        track.balls.push(ball);
      }
      return;
    }
    const active = track.balls.filter((b) => !b.flight?.merging);
    active.sort((a, b) => a.slot - b.slot);
    const keep = Math.min(active.length, targets.length);
    for (let i = 0; i < keep; i++) {
      const ball = active[i];
      ball.slot = i;
      this.startFlight(ball, targets[i], cur.t, segEnd, false);
    }
    if (targets.length > active.length) {
      const extras = targets.slice(active.length);
      for (let i = 0; i < extras.length; i++) {
        const donor = active[active.length - 1];
        const ball = this.createBall(track, active.length + i);
        ball.mesh.position.copy(donor.mesh.position);
        ball.slot = active.length + i;
        this.resetTrail(ball);
        this.startFlight(ball, extras[i], cur.t, segEnd, false);
        track.balls.push(ball);
        active.push(ball);
      }
    } else if (active.length > targets.length) {
      const pool = active.slice(targets.length);
      while (pool.length > 0) {
        let farIdx = 0;
        let farDist = -1;
        let farTarget = targets[0];
        for (let i = 0; i < pool.length; i++) {
          const pos = pool[i].mesh.position;
          let best = Infinity;
          let bestTarget = targets[0];
          for (const t of targets) {
            const d = pos.distanceToSquared(t);
            if (d < best) {
              best = d;
              bestTarget = t;
            }
          }
          if (best > farDist) {
            farDist = best;
            farIdx = i;
            farTarget = bestTarget;
          }
        }
        const ball = pool.splice(farIdx, 1)[0];
        this.startFlight(ball, farTarget, cur.t, segEnd, true);
      }
    }
  }
  private animate(track: TrackState, time: number): void {
    for (const ball of [...track.balls]) {
      if (ball.flight) {
        const f = ball.flight;
        const span = f.t1 - f.t0;
        const p =
          span > 1e-6 ? Math.min(1, Math.max(0, (time - f.t0) / span)) : 1;
        const hops = f.hops;
        const q = p * hops;
        const seg = Math.min(hops - 1, Math.floor(q));
        const local = q - seg;
        const segFrom = f.from.clone().lerp(f.to, seg / hops);
        const segTo = f.from.clone().lerp(f.to, (seg + 1) / hops);
        const eased = local * local * (3 - 2 * local);
        const arc = Math.sin(Math.PI * local) * BALL_HOP_HEIGHT;
        ball.mesh.position.lerpVectors(segFrom, segTo, eased);
        ball.mesh.position.z += arc;
        this.pushTrail(ball, ball.mesh.position);
        if (f.merging) {
          const fadeStart =
            1 - BALL_MERGE_FADE / Math.max(span, BALL_MERGE_FADE);
          ball.material.opacity =
            p >= fadeStart ? 1 - (p - fadeStart) / (1 - fadeStart) : 1;
          if (p >= 1) {
            this.removeBall(track, ball);
            track.balls.splice(track.balls.indexOf(ball), 1);
            continue;
          }
        } else if (p >= 1) {
          ball.mesh.position.copy(f.to);
          this.clearFlight(ball);
        }
      } else {
        const bounce = Math.abs(Math.sin(time * 3 + ball.slot * 1.7));
        ball.mesh.position.z = GLOW_Z + bounce * BALL_IDLE_BOUNCE;
        this.pushTrail(ball, ball.mesh.position);
      }
    }
  }
  private pushTrail(ball: Ball, pos: THREE.Vector3): void {
    const pts = ball.trailPts;
    pts.unshift(pos.clone());
    if (pts.length > BALL_TRAIL_POINTS) pts.length = BALL_TRAIL_POINTS;
    const attr = ball.trailGeo.getAttribute(
      "position",
    ) as THREE.BufferAttribute;
    for (let i = 0; i < BALL_TRAIL_POINTS; i++) {
      const v = pts[Math.min(i, pts.length - 1)];
      attr.setXYZ(i, v.x, v.y, v.z);
    }
    attr.needsUpdate = true;
  }
  private startFlight(
    ball: Ball,
    to: THREE.Vector3,
    t0: number,
    t1: number,
    merging: boolean,
  ): void {
    const span = Math.max(t1, t0 + 0.05) - t0;
    ball.flight = {
      from: ball.mesh.position.clone(),
      to,
      t0,
      t1: t0 + span,
      merging,
      hops: Math.max(
        1,
        Math.min(BALL_MAX_HOPS, Math.round(span / BALL_HOP_SECONDS)),
      ),
    };
    ball.mesh.scale.setScalar(1);
    if (merging) ball.material.transparent = true;
  }
  private clearFlight(ball: Ball): void {
    ball.flight = null;
    if (ball.material.transparent) {
      ball.material.transparent = false;
      ball.material.opacity = 1;
    }
  }
  private segmentEnd(track: TrackState, k: number): number {
    const next = track.events[k + 1];
    return next ? next.t : track.events[k].t + LAST_HOLD_SECONDS;
  }
  private createBall(track: TrackState, slot: number): Ball {
    const color = trackColor(track.trackIndex);
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: BALL_EMISSIVE_INTENSITY,
      roughness: 0.3,
      metalness: 0.1,
      transparent: false,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.userData.trackIndex = track.trackIndex;
    mesh.userData.slot = slot;
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(BALL_TRAIL_POINTS * 3), 3),
    );
    const trailMaterial = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: BALL_TRAIL_OPACITY,
      depthWrite: false,
    });
    const trail = new THREE.Line(trailGeo, trailMaterial);
    trail.frustumCulled = false;
    this.root.add(mesh, trail);
    const ball: Ball = {
      mesh,
      material,
      slot,
      flight: null,
      trail,
      trailGeo,
      trailMaterial,
      trailPts: [],
    };
    for (let i = 0; i < BALL_TRAIL_POINTS; i++) {
      ball.trailPts.push(mesh.position.clone());
    }
    return ball;
  }
  private resetTrail(ball: Ball): void {
    ball.trailPts.length = 0;
    for (let i = 0; i < BALL_TRAIL_POINTS; i++) {
      ball.trailPts.push(ball.mesh.position.clone());
    }
    this.pushTrail(ball, ball.mesh.position);
  }
  private removeBall(track: TrackState, ball: Ball): void {
    this.root.remove(ball.mesh, ball.trail);
    ball.material.dispose();
    ball.trailGeo.dispose();
    ball.trailMaterial.dispose();
    const idx = track.balls.indexOf(ball);
    if (idx >= 0) track.balls.splice(idx, 1);
  }
}
