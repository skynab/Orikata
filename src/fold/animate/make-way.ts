import { Matrix4, Vector3 } from 'three';
import { box, crossDepth, overlapping } from '../cross3d';
import { LAYER_GAP } from '../frames';
import { signedArea } from '../geometry2d';
import { centroid } from '../geometry3d';
import type { Vec3 } from '../types';
import { pieces } from './hinges';
import { passesThrough, rawPose, touching } from './pose';
import { type FaceTrack, SLACK, type Transition } from './types';

/**
 * Separate paper lifted out of the way while a step plays (tucking a point under another unit), and which side of
 * each other faces lie.
 */

/** When the other paper is in its way, part of the step plays while the paper making way is up. */
const OPEN = 0.25;
const PLAY: [number, number] = [0.2, 0.75];
export const WAY_SAMPLES = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9];
const CLOSE_SAMPLES = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
export const STAGE_SAMPLES = Array.from({ length: 31 }, (_, i) => (i + 1) / 32);
/** Which way round a half turn goes is judged along the way, and closely as it lands, where layers settle into order. */
export const WAY_ROUND_SAMPLES = [0.25, 0.5, 0.75, 0.9, 0.95, 0.98];
/** How far to try lifting paper out of the way, in degrees. */
const TILTS = [10, 20, 35, 50, 70, 90];

/**
 * Paper passing through a separate piece of paper that otherwise stays put (tucking a point under another
 * unit) can instead find that piece lifted out of its way, as you'd lift it with your other hand: the piece
 * tilts up about a line on the table at its far side, the step plays, and it comes back down. Tries tilting
 * each way, as little as works, and keeps it only if less paper passes through paper.
 */
export function withWayMade(t: Transition): Transition {
  const crossing: [number, number][] = [];
  const now = passesThrough(t, WAY_SAMPLES, { pairs: crossing });
  if (!now) return t;
  // Pieces that stay put (give or take the gap between layers as the stack is renumbered), with moving paper
  // crossing them.
  const put = t.motions.map((m) => !m.angle && m.shift.length() < SLACK);
  const candidates = pieces(t.faces).filter((piece) => {
    if (piece.some((f) => !put[t.faces[f].motion])) return false;
    const inside = new Set(piece);
    return crossing.some(([a, b]) => inside.has(a) !== inside.has(b) && !put[t.faces[inside.has(a) ? b : a].motion]);
  });
  if (!candidates.length) return t;
  // Each lift is judged by the paper passing through the lifted piece, closely, since a moving point can slip
  // through it in a moment; the smallest lift that does best wins, if it beats not lifting at all.
  let best: Transition | null = null;
  let fewest = Infinity;
  let least = Infinity;
  const roughly = WAY_SAMPLES.map((s) => ({ s, pose: rawPose(t, played(s)) }));
  const closely = CLOSE_SAMPLES.map((s) => ({ s, pose: rawPose(t, played(s)) }));
  for (const piece of candidates) {
    const points = piece.flatMap((f) => t.faces[f].before);
    const bottom = Math.min(...points.map((p) => p[1]));
    const lifted = t.faces.map(() => false);
    for (const f of piece) lifted[f] = true;
    // The rest of the paper moves the same however the piece is lifted: place it once for each moment looked at.
    const throughLifted = (way: NonNullable<Transition['makeWay']>, at: { s: number; pose: Vec3[][] }[], limit: number) => {
      let count = 0;
      for (const { s, pose } of at) {
        if (count > limit) break;
        const placed = tilted(way, s, pose);
        const boxes = placed.map(box);
        for (const a of piece) {
          for (let b = 0; b < placed.length; b++) {
            if (lifted[b] || touching(t.faces, a, b) || !overlapping(boxes[a], boxes[b])) continue;
            if (crossDepth(placed[a], placed[b]) > 2.5 * LAYER_GAP) count++;
          }
        }
      }
      return count;
    };
    const tilt = (d: number, degrees: number): Transition => {
      // Lift the side towards (nx, nz), turning about a line across that direction at the piece's far edge.
      const [nx, nz] = [Math.cos((d * Math.PI) / 4), Math.sin((d * Math.PI) / 4)];
      const far = points.reduce((a, p) => (p[0] * nx + p[2] * nz < a[0] * nx + a[2] * nz ? p : a));
      return { ...t, makeWay: { lifted, pivot: [far[0], bottom, far[2]], axis: [-nz, 0, nx], angle: (degrees * Math.PI) / 180 } };
    };
    // A rough look at every way of lifting it first, then a close one up from the best of those.
    let rough: { d: number; k: number; count: number } | null = null;
    for (let d = 0; d < 8; d++) {
      for (let k = 0; k < TILTS.length; k++) {
        if (rough && !rough.count && k >= rough.k) break;
        const count = throughLifted(tilt(d, TILTS[k]).makeWay!, roughly, rough?.count ?? Infinity);
        if (!rough || count < rough.count || (count === rough.count && k < rough.k)) rough = { d, k, count };
        if (!count) break;
      }
    }
    for (let k = rough!.k; k < TILTS.length; k++) {
      if (TILTS[k] > least && fewest === 0) break;
      const tried = tilt(rough!.d, TILTS[k]);
      const count = throughLifted(tried.makeWay!, closely, fewest);
      if (count < fewest || (count === fewest && TILTS[k] < least)) [best, fewest, least] = [tried, count, TILTS[k]];
      if (!count) break;
    }
  }
  return best && passesThrough(best, WAY_SAMPLES) < now ? best : t;
}

/** A transition with paper making way: the rest plays in the middle, while the lifted paper is up. */
export function wayMadePose(t: Transition, s: number): Vec3[][] {
  return tilted(t.makeWay!, s, rawPose({ ...t, makeWay: undefined }, played(s)));
}

/** How far through the rest of the step it is, `s` of the way through, while paper makes way. */
const played = (s: number) => Math.min(1, Math.max(0, (s - PLAY[0]) / (PLAY[1] - PLAY[0])));

/** The pose with the lifted paper tilted up as far as it is `s` of the way through. */
function tilted({ lifted, pivot, axis, angle }: NonNullable<Transition['makeWay']>, s: number, pose: Vec3[][]): Vec3[][] {
  const open = smooth(Math.min(1, s / OPEN, (1 - s) / OPEN));
  if (!open) return pose;
  const m = new Matrix4()
    .makeTranslation(...pivot)
    .multiply(new Matrix4().makeRotationAxis(new Vector3(...axis), angle * open))
    .multiply(new Matrix4().makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
  const p = new Vector3();
  return pose.map((points, f) => (lifted[f] ? points.map((q) => p.set(...q).applyMatrix4(m).toArray() as Vec3) : points));
}

export const smooth = (x: number) => x * x * (3 - 2 * x);

/** Which side of u's plane w ends up on (by the gap between stacked layers): positive is u's front. */
export function sideAfter(faces: FaceTrack[], u: number, w: number): number {
  const nu = planeNormal(faces[u].after);
  const cu = centroid(faces[u].after);
  const cw = centroid(faces[w].after);
  return nu.dot(new Vector3(cw[0] - cu[0], cw[1] - cu[1], cw[2] - cu[2]));
}

/** Which side of u's plane w starts on (by the gap between stacked layers): positive is u's front. */
export function sideBefore(faces: FaceTrack[], u: number, w: number): number {
  const nu = planeNormal(faces[u].before);
  const cu = centroid(faces[u].before);
  const cw = centroid(faces[w].before);
  return nu.dot(new Vector3(cw[0] - cu[0], cw[1] - cu[1], cw[2] - cu[2]));
}

/** Whether w lies folded over onto u, before or after the step: the same side of the sheet faces opposite ways. */
export function foldedOnto(faces: FaceTrack[], u: number, w: number, when: 'before' | 'after'): boolean {
  const front = (f: FaceTrack) => planeNormal(f[when]).multiplyScalar(Math.sign(signedArea(f.paper)) || 1);
  return front(faces[u]).dot(front(faces[w])) < 0;
}

/** Which side of u's plane (before the step) w is on, turned a quarter turn about the edge, `way` round. */
export function sideHalfway(faces: FaceTrack[], u: number, w: number, a: Vec3, edge: Vector3, way: number): number {
  const nu = planeNormal(faces[u].before);
  const c = centroid(faces[w].before);
  const p = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).applyAxisAngle(edge, (way * Math.PI) / 2);
  return nu.dot(p);
}

/** A face's unit normal, from its first three corners, for three.js. */
function planeNormal(points: Vec3[]): Vector3 {
  const [a, b, c] = points.map((p) => new Vector3(...p));
  return b.clone().sub(a).cross(c.clone().sub(a)).normalize();
}
