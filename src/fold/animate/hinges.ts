import { Matrix4, Quaternion, Vector3 } from 'three';
import { type Cut, joinedSegment } from '../geometry2d';
import type { Vec2, Vec3 } from '../types';
import { foldedOnto, sideAfter, sideBefore, sideHalfway } from './make-way';
import { affine } from './motion';
import { type FaceTrack, SLACK, type Transition } from './types';

/**
 * Faces hanging from each other crease by crease, when part of the paper stays still: the hinges, which way round
 * each turns, and the pieces of paper joined along edges.
 */

/**
 * Finds how each face hangs from the paper that stays still, crease by crease: a face joined to a placed face
 * along an edge, whose move relative to it is a turn about that edge, hangs from it. Null if no paper stays
 * still (turning the paper over, say), when every face just takes its own motion.
 */
export function hingesFor(faces: FaceTrack[], reps: { q: Quaternion; t: Vector3; faces: number[] }[]): Transition['hinges'] | null {
  // Paper that stays still, give or take the gap between layers as the stack is renumbered (every such group:
  // separate pieces of paper can each stay put).
  const still = reps.map((r) => Math.abs(r.q.w) > 1 - 1e-9 && r.t.length() < SLACK);
  const roots = faces.filter((f) => still[f.motion]).length;
  if (!roots) return null;
  const n = faces.length;
  const maps = faces.map((f) => {
    const r = reps[f.motion];
    return new Matrix4().makeRotationFromQuaternion(r.q).setPosition(r.t);
  });
  const inverse = maps.map((m) => m.clone().invert());
  // Faces sharing an edge on the sheet, and where that edge is before the step.
  const joins: { other: number; a: Vec3; b: Vec3 }[][] = faces.map(() => []);
  for (const { i, j, shared } of sharedEdges(faces)) {
    const place = affine(faces[i].paper, faces[i].before);
    const [pa, pb] = shared.map(place);
    joins[i].push({ other: j, a: pa, b: pb });
    joins[j].push({ other: i, a: pa, b: pb });
  }

  const parent = new Array<number>(n).fill(-2);
  const at: Vec3[] = faces.map(() => [0, 0, 0]);
  const dir: Vec3[] = faces.map(() => [0, 0, 0]);
  const angle = new Array<number>(n).fill(0);
  // For a half turn, how clearly the side of its parent it lands on (or lifts off) says which way round.
  const clear = new Array<number>(n).fill(Infinity);
  const order: number[] = [];
  const queue: number[] = [];
  faces.forEach((f, i) => {
    if (still[f.motion]) {
      parent[i] = -1;
      order.push(i);
      queue.push(i);
    }
  });
  const pv = new Vector3();
  const qv = new Vector3();
  while (queue.length) {
    const u = queue.shift()!;
    for (const { other: w, a, b } of joins[u]) {
      if (parent[w] !== -2) continue;
      // w's move relative to u, in the paper's position before the step: it must leave the shared edge put.
      const rel = inverse[u].clone().multiply(maps[w]);
      const fixed = [a, b].every((p) => pv.set(...p).applyMatrix4(rel).distanceTo(qv.set(...p)) < SLACK);
      if (!fixed) continue;
      const q = new Quaternion().setFromRotationMatrix(rel);
      if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      let turn = 2 * Math.acos(Math.min(1, q.w));
      const edge = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (turn > 1e-9) {
        const axis = new Vector3(q.x, q.y, q.z).normalize();
        if (axis.dot(edge) < 0) turn = -turn;
        // A half turn can go either way round: the way that brings w down on the side of u it ends up on. Or,
        // opening out flat with u, the way that lifts it off the side of u it lay on: where it ends up says
        // nothing then (the boat's ends, opening out as its sides fold up, went half of them the wrong way).
        if (Math.abs(Math.abs(turn) - Math.PI) < 1e-3) {
          const opening = foldedOnto(faces, u, w, 'before') && !foldedOnto(faces, u, w, 'after');
          const side = opening ? sideBefore(faces, u, w) : sideAfter(faces, u, w);
          clear[w] = Math.abs(side);
          const wanted = Math.sign(side) || 1;
          if (Math.sign(sideHalfway(faces, u, w, a, edge, Math.sign(turn))) !== wanted) turn = -turn;
        }
      }
      parent[w] = u;
      at[w] = a;
      dir[w] = [edge.x, edge.y, edge.z];
      angle[w] = turn;
      order.push(w);
      queue.push(w);
    }
  }
  sameWayRound(faces, parent, at, dir, angle, clear);
  // Paper staying put still slides by the few gaps between layers its stack is renumbered by, as it goes.
  const shift = faces.map((f): Vec3 => (still[f.motion] ? reps[f.motion].t.toArray() as Vec3 : [0, 0, 0]));
  return order.length > roots ? { parent, at, dir, angle, order, lift: 0, shift } : null;
}

/**
 * Faces joined along a crease, each turning a half turn from still paper about the same line, go the same way
 * round, or the crease between them comes apart by their whole width on the way, and the joins hold the paper as
 * it started until the very end, where it jumps into place. The masu box's lock: the end flap's sides, folded in
 * onto it, end level with the wall layer they hang from (or a layer outside it), so where they land says little,
 * and they went round outside the wall while the flap went over its top. The face whose side is the less clear
 * (`clear`, see `hingesFor`) turns the way the other does. Faces joined along the line itself are left alone.
 */
function sameWayRound(faces: FaceTrack[], parent: number[], at: Vec3[], dir: Vec3[], angle: number[], clear: number[]) {
  const half = (i: number) => parent[i] >= 0 && parent[parent[i]] === -1 && Math.abs(Math.abs(angle[i]) - Math.PI) < 1e-3;
  const v = (p: Vec3) => new Vector3(...p);
  // How far a point is from face i's hinge line.
  const off = (i: number, p: Vec3) => v(p).sub(v(at[i])).cross(v(dir[i])).length();
  for (const { i, j, shared } of sharedEdges(faces)) {
    if (!half(i) || !half(j) || parent[i] === j || parent[j] === i) continue;
    const [di, dj] = [v(dir[i]), v(dir[j])];
    if (Math.abs(di.dot(dj)) < 1 - 1e-6 || off(i, at[j]) > SLACK) continue;
    const place = affine(faces[i].paper, faces[i].before);
    if (shared.every((q) => off(i, place(q)) < SLACK)) continue;
    if (Math.sign(angle[i]) * Math.sign(angle[j]) * di.dot(dj) > 0) continue;
    const k = clear[i] < clear[j] ? i : j;
    angle[k] = -angle[k];
  }
}

/** The cuts in the paper a step's faces were made from (see `moving`): faces meeting along one aren't joined. */
export const cutsOf = new WeakMap<FaceTrack[], Cut[]>();

/** Pairs of faces joined along an edge on the sheet, and that edge. */
export function sharedEdges(faces: FaceTrack[]): { i: number; j: number; shared: [Vec2, Vec2] }[] {
  const cuts = cutsOf.get(faces);
  const out: { i: number; j: number; shared: [Vec2, Vec2] }[] = [];
  const bounds = faces.map((f) => {
    const us = f.paper.map((p) => p[0]);
    const vs = f.paper.map((p) => p[1]);
    return [Math.min(...us), Math.min(...vs), Math.max(...us), Math.max(...vs)];
  });
  for (let i = 0; i < faces.length; i++) {
    for (let j = i + 1; j < faces.length; j++) {
      const [a, b] = [bounds[i], bounds[j]];
      if (a[2] < b[0] - 1e-9 || b[2] < a[0] - 1e-9 || a[3] < b[1] - 1e-9 || b[3] < a[1] - 1e-9) continue;
      const shared = joinedSegment(faces[i].paper, faces[j].paper, cuts);
      if (shared) out.push({ i, j, shared: shared as [Vec2, Vec2] });
    }
  }
  return out;
}

/** The pieces of paper in a transition: faces joined to each other on the sheet, directly or through others. */
export function pieces(faces: FaceTrack[]): number[][] {
  const root = faces.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (const { i, j } of sharedEdges(faces)) root[find(i)] = find(j);
  const groups = new Map<number, number[]>();
  faces.forEach((_, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(i);
  });
  return [...groups.values()];
}
