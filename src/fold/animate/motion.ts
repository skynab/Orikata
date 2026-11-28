import { Matrix4, Quaternion, Vector3 } from 'three';
import { box, crossDepth, overlapping } from '../cross3d';
import { framesOf, LAYER_GAP, sphereAround } from '../frames';
import { centroid } from '../geometry3d';
import type { OrigamiModel, Vec2, Vec3 } from '../types';
import { WAY_ROUND_SAMPLES } from './make-way';
import { rawPose, touching } from './pose';
import { stepTransition } from './steps';
import type { FaceTrack, Motion } from './types';

/**
 * Rigid-motion maths: screw motions, the affine map from a face's sheet to where it is, the rigid fit between two
 * poses, and how high moving paper lifts and eases.
 */

/**
 * A sphere around the paper for step k, for framing the camera: it covers the step from start to end,
 * including mid-fold poses like a sheet lifted to turn over. Step 0 is the paper before the first step.
 */
export function stepBound(model: OrigamiModel, k: number): { center: Vec3; radius: number } {
  const frames = framesOf(model);
  if (k === 0) return sphereAround(frames[0].vertices_coords);
  const t = stepTransition(model, k);
  const points: Vec3[] = [...frames[k - 1].vertices_coords, ...frames[k].vertices_coords];
  for (const s of [0.25, 0.5, 0.75]) for (const face of rawPose(t, s)) points.push(...face);
  return sphereAround(points);
}

export const turn = new Quaternion();
export const v = new Vector3();

/**
 * How far up paper lifted off the table is, `s` of the way through a step, as a share of its lift: up quickly,
 * held, and down again at the end, as you'd pick the model up. Rising slowly, a dip near the start or end of the
 * step would need the model lifted far higher to clear the table there.
 */
export const raised = (s: number) => Math.min(1, 3 * Math.sin(Math.PI * s));

export function move(m: Motion, [x, y, z]: Vec3, s: number): Vec3 {
  v.set(x, y, z);
  if (m.angle) {
    turn.setFromAxisAngle(m.axis, m.angle * s);
    v.sub(m.pivot).applyQuaternion(turn).add(m.pivot);
  }
  v.addScaledVector(m.shift, s);
  v.y += m.lift * raised(s);
  if (m.ease) v.addScaledVector(m.ease, Math.sin(Math.PI * s));
  return [v.x, v.y, v.z];
}

/** Maps points on the unfolded sheet to 3D, for a face whose corners are at `paper` and `world`. */
export function affine(paper: Vec2[], world: Vec3[]): (p: Vec2) => Vec3 {
  const [i, j, k] = spread(paper);
  const [q0, q1, q2] = [paper[i], paper[j], paper[k]];
  const [w0, w1, w2] = [world[i], world[j], world[k]];
  const a = [q1[0] - q0[0], q1[1] - q0[1]];
  const b = [q2[0] - q0[0], q2[1] - q0[1]];
  const det = a[0] * b[1] - a[1] * b[0];
  return ([u, vv]) => {
    const du = u - q0[0];
    const dv = vv - q0[1];
    const alpha = (du * b[1] - dv * b[0]) / det;
    const beta = (a[0] * dv - a[1] * du) / det;
    return [0, 1, 2].map((c) => w0[c] + alpha * (w1[c] - w0[c]) + beta * (w2[c] - w0[c])) as Vec3;
  };
}

/** The three corners of a polygon that make the largest triangle, for numerically stable maths. */
export function spread(paper: Vec2[]): [number, number, number] {
  let best: [number, number, number] = [0, 1, 2];
  let bestArea = -1;
  for (let j = 1; j < paper.length; j++) {
    for (let k = j + 1; k < paper.length; k++) {
      const area = Math.abs(
        (paper[j][0] - paper[0][0]) * (paper[k][1] - paper[0][1]) - (paper[j][1] - paper[0][1]) * (paper[k][0] - paper[0][0]),
      );
      if (area > bestArea) [bestArea, best] = [area, [0, j, k]];
    }
  }
  return best;
}

/** The rotation and translation taking a face's corners from `before` to `after`. */
export function rigid(paper: Vec2[], before: Vec3[], after: Vec3[]): { q: Quaternion; t: Vector3 } {
  const idx = spread(paper);
  const basis = (pts: Vec3[]) => {
    const [p0, p1, p2] = idx.map((i) => new Vector3(...pts[i]));
    const e1 = p1.clone().sub(p0).normalize();
    const n = e1.clone().cross(p2.clone().sub(p0)).normalize();
    const e2 = n.clone().cross(e1);
    return { m: new Matrix4().makeBasis(e1, e2, n), origin: p0 };
  };
  const b = basis(before);
  const a = basis(after);
  const rotation = a.m.clone().multiply(b.m.clone().transpose());
  const q = new Quaternion().setFromRotationMatrix(rotation);
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
  const t = a.origin.clone().sub(b.origin.clone().applyQuaternion(q));
  return { q, t };
}

/**
 * The screw motions for a rotation + translation, which can be played part way: one, or for a half turn, the
 * two ways round.
 */
export function screwsFor(q: Quaternion, t: Vector3): Motion[] {
  const angle = 2 * Math.acos(Math.min(1, q.w));
  if (angle < 1e-6) return [{ axis: new Vector3(0, 1, 0), angle: 0, pivot: new Vector3(), shift: t.clone(), lift: 0 }];
  const axis = new Vector3(q.x, q.y, q.z).normalize();
  const screw = (ax: Vector3): Motion => {
    const d = t.dot(ax);
    const perp = t.clone().addScaledVector(ax, -d);
    const pivot = perp.clone().add(ax.clone().cross(perp).multiplyScalar(1 / Math.tan(angle / 2))).multiplyScalar(0.5);
    return { axis: ax, angle, pivot, shift: ax.clone().multiplyScalar(d), lift: 0 };
  };
  return angle > Math.PI - 1e-3 ? [screw(axis), screw(axis.clone().negate())] : [screw(axis)];
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * How much paper the moves `group` pass through on the way, against the faces moving otherwise: the number
 * of crossings, at a few points along the way, deeper than the gap between stacked layers.
 */
export function throughPaper(faces: FaceTrack[], motions: Motion[], group: number[], ignore: boolean[]): number {
  const inGroup = new Set(group);
  let count = 0;
  for (const s of WAY_ROUND_SAMPLES) {
    const pose = faces.map((f) => f.before.map((p) => move({ ...motions[f.motion], lift: 0 }, p, s)));
    const boxes = pose.map(box);
    for (let a = 0; a < faces.length; a++) {
      if (!inGroup.has(faces[a].motion)) continue;
      for (let b = 0; b < faces.length; b++) {
        if (ignore[b] || inGroup.has(faces[b].motion) || !overlapping(boxes[a], boxes[b])) continue;
        if (touching(faces, a, b)) continue;
        if (crossDepth(pose[a], pose[b]) > 2.5 * LAYER_GAP) count++;
      }
    }
  }
  return count;
}

export function midHeight(m: Motion, points: Vec3[]): number {
  return points.reduce((sum, p) => sum + move(m, p, 0.5)[1], 0) / points.length;
}

/** For a stack turning about a level crease: away from the crease, across it, by how far its bottom is below the turn. */
export function easeFor(m: Motion, points: Vec3[]): Vector3 | undefined {
  if (!m.angle || Math.abs(m.axis.y) > 1e-6) return undefined;
  const below = m.pivot.y - Math.min(...points.map((p) => p[1]));
  if (below < 1e-9) return undefined;
  const c = centroid(points);
  const out = new Vector3(c[0] - m.pivot.x, 0, c[2] - m.pivot.z);
  out.addScaledVector(m.axis, -out.dot(m.axis)).setY(0);
  return out.lengthSq() > 1e-18 ? out.normalize().multiplyScalar(below) : undefined;
}

/**
 * How far to raise the move so it doesn't dip below the table. The lift rises and falls through the move, so a
 * dip early on (a tall shape turning over) needs more of it than one halfway.
 */
export function liftFor(m: Motion, points: Vec3[]): number {
  let need = 0;
  for (let i = 1; i < 16; i++) {
    const lowest = Math.min(...points.map((p) => move(m, p, i / 16)[1]));
    if (lowest < -1e-4) need = Math.max(need, -lowest / raised(i / 16));
  }
  return need ? need + 0.02 : 0;
}

/**
 * How far through its own turn a hinged face is, `s` of the way through the step, `depth` hinges out from the
 * paper staying still. Folds of several creases rarely move in step: with `stagger` above 0 the creases
 * nearest the still paper fold first, below 0 the outermost do.
 */
export function stagger(amount: number, depth: number, deepest: number, s: number): number {
  if (!amount || deepest <= 1) return s;
  const k = amount > 0 ? (depth - 1) / (deepest - 1) : (deepest - depth) / (deepest - 1);
  const span = 1 - Math.abs(amount);
  const start = k * (1 - span);
  return Math.min(1, Math.max(0, (s - start) / span));
}
