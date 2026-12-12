import { box, cornerKeys, crossDepth, overlapping } from '../cross3d';
import { LAYER_GAP } from '../frames';
import type { Vec3 } from '../types';
import { fixesFor } from './apart';
import { hingedPose, landed } from './in-step';
import { applyFix, cornerGroups, JOIN_SAMPLES, spreads } from './joined';
import { wayMadePose } from './make-way';
import { affine, move } from './motion';
import { blendedPose, fitted } from './transition';
import type { FaceTrack, Transition } from './types';

/**
 * Where every face is partway through a transition, joined up and held apart as drawn, and which faces pass through
 * each other.
 */

/**
 * Each face's corners `s` of the way (0–1) through the step: as each face moves, then with paper that has come
 * apart on the way (a compound fold, faces each going their own way) pulled back together.
 */
export function poseAt(t: Transition, s: number): Vec3[][] {
  const pose = fixedPose(t, s);
  // Resting on the table: lifted to clear it where something would dip below, but no higher. A lift big enough
  // for the deepest dip would otherwise hold the paper up in the air for the rest of the step. All of it moves
  // together, so nothing is pushed up through the paper above it. At the ends of the step too: paper shaped
  // upside down, a plane's wings opened before it's turned over, can reach a little below the table.
  let low = Infinity;
  for (const face of pose) for (const p of face) low = Math.min(low, p[1]);
  return Math.abs(low) > 1e-9 ? pose.map((face) => face.map(([x, y, z]): Vec3 => [x, y - low, z])) : pose;
}

/** Each face's corners `s` of the way through the step, put right (see `poseAt`) but not yet set down on the table. */
export function fixedPose(t: Transition, s: number): Vec3[][] {
  const pose = rawPose(t, s);
  // Not at the very start, where the paper is as the step before left it; at the end, with layers held apart.
  const fixes = s > 0 && !t.asIs ? fixesFor(t) : null;
  if (!fixes) return pose;
  const x = Math.min(1, s) * JOIN_SAMPLES;
  const i = Math.min(JOIN_SAMPLES - 1, Math.floor(x));
  const w = x - i;
  return pose.map((face, f) => {
    // Each face turned about its middle and moved, as blended between the samples either side: still rigid.
    const [a, b] = [fixes[i][f], fixes[i + 1][f]];
    return applyFix({ q: a.q.clone().slerp(b.q, w), shift: a.shift.clone().lerp(b.shift, w) }, face);
  });
}

/** Each face's corners `s` of the way through the step, as each face moves. */
export function rawPose(t: Transition, s: number): Vec3[][] {
  if (s <= 0) return t.faces.map((f) => f.before);
  if (s >= 1) return t.faces.map((f) => f.after);
  if (t.replay) return t.replay(s);
  if (t.backwards) {
    const back = t.backwards;
    const forward = back.t;
    const pose = poseAt(forward, 1 - s);
    if ('corners' in back)
      return t.faces.map((f, i) =>
        fitted(
          f.paper,
          f.paper.map((p, c) => affine(forward.faces[back.corners[i][c]].paper, pose[back.corners[i][c]])(p)),
        ),
      );
    return t.faces.map((f, i) => f.paper.map(affine(forward.faces[back.ancestors[i]].paper, pose[back.ancestors[i]])));
  }
  if (t.makeWay) return wayMadePose(t, s);
  if (t.path) {
    const { parts, ancestors } = t.path;
    const j = Math.min(parts.length - 1, Math.floor(s * parts.length));
    const pose = rawPose(parts[j], s * parts.length - j);
    // Each face is part of a face of that stretch: place its corners like that face's.
    return t.faces.map((f, i) => {
      const a = ancestors[j][i];
      return f.paper.map(affine(parts[j].faces[a].paper, pose[a]));
    });
  }
  if (t.hinges) return hingedPose(t, s);
  if (t.blend) return blendedPose(t, s);
  return t.faces.map((f, i) => {
    const m = t.motions[f.motion];
    return f.before.map((p) => move(t.grounded?.[i] ? { ...m, lift: 0 } : m, p, landed(t, i, s)));
  });
}

/** Which faces share a corner on the sheet (joined there, so they touch without crossing), worked out once per step. */
const joinedAt = new WeakMap<FaceTrack[], Uint8Array>();
export function touching(faces: FaceTrack[], a: number, b: number): boolean {
  let m = joinedAt.get(faces);
  if (!m) {
    const n = faces.length;
    const keys = faces.map((f) => cornerKeys(f.paper));
    m = new Uint8Array(n * n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if ([...keys[i]].some((k) => keys[j].has(k))) m[i * n + j] = m[j * n + i] = 1;
    joinedAt.set(faces, m);
  }
  return m[a * faces.length + b] === 1;
}

/**
 * How far paper comes apart as a step plays, as the viewer draws it, at the most of `samples` (0–1): for each point
 * of paper on several faces, how much further its corners stray from where they are on average than at either end
 * of the step. What's apart at the ends anyway (layers' gaps at a fold, paper riding on paper, the two sides of a
 * cut) doesn't count.
 */
export function partedBy(t: Transition, samples: number[]): number {
  const groups = cornerGroups(t.faces);
  if (!groups.length) return 0;
  const [first, last] = [spreads(poseAt(t, 0), groups), spreads(poseAt(t, 1), groups)];
  const ends = first.map((d, g) => Math.max(d, last[g]));
  return Math.max(0, ...samples.flatMap((s) => spreads(poseAt(t, s), groups).map((d, g) => d - ends[g])));
}

/** Whether two faces move as one through a transition, so they can't pass through each other. Bending paper never does. */
export function together(t: Transition, a: number, b: number): boolean {
  if (t.blend) return false;
  return t.faces[a].motion === t.faces[b].motion && (!t.makeWay || t.makeWay.lifted[a] === t.makeWay.lifted[b]);
}

/** How much paper passes through paper in a transition: crossings deeper than stacking, at a few points. */
export function passesThrough(
  t: Transition,
  samples = [0.25, 0.5, 0.75],
  { only, limit = Infinity, pairs }: { only?: (a: number, b: number) => boolean; limit?: number; pairs?: [number, number][] } = {},
): number {
  let count = 0;
  for (const s of samples) {
    if (count > limit) break;
    const pose = rawPose(t, s);
    const boxes = pose.map(box);
    for (let a = 0; a < pose.length; a++) {
      for (let b = a + 1; b < pose.length; b++) {
        if ((only && !only(a, b)) || together(t, a, b) || !overlapping(boxes[a], boxes[b])) continue;
        if (touching(t.faces, a, b)) continue;
        if (crossDepth(pose[a], pose[b]) > 2.5 * LAYER_GAP) {
          count++;
          pairs?.push([a, b]);
        }
      }
    }
  }
  return count;
}
