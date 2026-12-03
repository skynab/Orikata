import { Quaternion, Vector3 } from 'three';
import { box, overlapping } from '../cross3d';
import { LAYER_GAP } from '../frames';
import { overlapArea } from '../geometry2d';
import { areaNormal } from '../geometry3d';
import type { Vec2, Vec3 } from '../types';
import { applyFix, JOIN_SAMPLES, type JoinFix, joinFixes } from './joined';
import { rawPose } from './pose';
import type { Transition } from './types';

/**
 * Keeping layers apart: stacked layers that meet as a step plays held a little apart, so they don't flicker through
 * each other.
 */


/**
 * How the paper is put right through a step: joined up where it came apart, and layers that meet face to face
 * on the way held apart. Null when neither is needed.
 */
export const fixed = new WeakMap<Transition, JoinFix[][] | null>();
export function fixesFor(t: Transition): JoinFix[][] | null {
  if (fixed.has(t)) return fixed.get(t)!;
  const join = joinFixes(t);
  const poses = Array.from({ length: JOIN_SAMPLES + 1 }, (_, i) => {
    const raw = rawPose(t, i / JOIN_SAMPLES);
    return join ? raw.map((face, f) => applyFix(join[i][f], face)) : raw;
  });
  const apart = apartShifts(t, poses);
  const out =
    join || apart
      ? poses.map((_, i) =>
          t.faces.map((_, f) => {
            const fix = join?.[i][f] ?? { q: new Quaternion(), shift: new Vector3() };
            return apart ? { q: fix.q, shift: fix.shift.clone().add(apart[i][f]) } : fix;
          }),
        )
      : null;
  fixed.set(t, out);
  return out;
}

/** How close (along their normal) overlapping layers lying face to face may come before they're held apart. */
const MEET = LAYER_GAP / 2;
const APART_ROUNDS = 4;
/** The furthest a face is moved to hold it apart from the layers it meets: a few layers' thickness. */
const MAX_APART = 4 * LAYER_GAP;

/**
 * Layers that come to lie face to face while a step plays (a stack's layers swapping order in a reverse fold,
 * say) are drawn flickering through each other. For each sample of the step, how far to move each face to
 * hold such layers half a layer apart, in the order they were last apart in: when they've passed through each
 * other, they swap in a step too small to see. Null if no layers meet.
 */
function apartShifts(t: Transition, poses: Vec3[][][]): Vector3[][] | null {
  // Bending paper is many small triangles, joined at every corner: never layers to hold apart.
  if (t.blend) return null;
  const n = t.faces.length;
  const order = new Map<number, number>();
  let any = false;
  const out = poses.map((start, i) => {
    const shifts = start.map(() => new Vector3());
    // Paper meeting where the step ends is held apart too (walls stood up onto paper that shared their layer
    // lying flat), in the order it came in.
    if (i === 0) return shifts;
    const normals = start.map((face) => new Vector3(...areaNormal(face)).normalize());
    // A few rounds, as holding two layers apart can push one onto a third.
    for (let round = 0; round < APART_ROUNDS; round++) {
      const pose = start.map((face, f) => face.map((p) => new Vector3(...p).add(shifts[f]).toArray() as Vec3));
      const boxes = pose.map(box);
      let moved = false;
      for (let a = 0; a < n; a++) {
        for (let b = a + 1; b < n; b++) {
          if (!overlapping(boxes[a], boxes[b]) || Math.abs(normals[a].dot(normals[b])) < 0.999) continue;
          const gap = normals[a].dot(new Vector3(...pose[b][0]).sub(new Vector3(...pose[a][0])));
          const key = a * n + b;
          const known = order.get(key);
          if (Math.abs(gap) >= MEET) {
            // Clearly apart: this is their order now.
            if (known !== undefined) order.set(key, Math.sign(gap));
            continue;
          }
          if (!faceToFace(pose[a], pose[b], normals[a])) continue;
          // Meeting: kept in the order they had at the last sample, or as they start out.
          const sign = known ?? (Math.sign(normals[a].dot(new Vector3(...poses[i - 1][b][0]).sub(new Vector3(...poses[i - 1][a][0])))) || 1);
          order.set(key, sign);
          const need = (MEET - sign * gap) / 2;
          shifts[a].addScaledVector(normals[a], -sign * need);
          shifts[b].addScaledVector(normals[a], sign * need);
          any = moved = true;
        }
      }
      // Nudged against a deep stack, layer by layer, a face could add up to a move you'd see.
      for (const v of shifts) if (v.length() > MAX_APART) v.setLength(MAX_APART);
      if (!moved) break;
    }
    return shifts;
  });
  return any ? out : null;
}

/** Whether two faces lying in one plane (with normal `n`) overlap there, rather than lying side by side. */
function faceToFace(a: Vec3[], b: Vec3[], n: Vector3): boolean {
  const e1 = new Vector3(...a[1]).sub(new Vector3(...a[0])).normalize();
  const e2 = n.clone().cross(e1);
  const o = new Vector3(...a[0]);
  const flat = (pts: Vec3[]) =>
    pts.map((p): Vec2 => {
      const d = new Vector3(...p).sub(o);
      return [d.dot(e1), d.dot(e2)];
    });
  return overlapArea(flat(a), flat(b)) > 1e-5;
}
