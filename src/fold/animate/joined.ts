import { Quaternion, Vector3 } from 'three';
import { box, clearanceDepth, overlapping } from '../cross3d';
import { LAYER_GAP } from '../frames';
import { areaNormal, centroid } from '../geometry3d';
import type { Vec2, Vec3 } from '../types';
import { sharedEdges } from './hinges';
import { rigid } from './motion';
import { rawPose, together, touching } from './pose';
import { type FaceTrack, SAME, type Transition } from './types';

/**
 * Keeping paper joined: paper torn apart by the faces' own moves pulled back together as it's drawn, as far as
 * passes no paper through paper.
 */


/** How far apart (in sheet widths) the same point of paper comes mid-step before it counts as torn. */
export const TEAR = 0.05;
/**
 * How far apart it may come before it's pulled back together, where that passes no paper through paper: past
 * how far the layers of a stack ease apart folding over. And where through a step to look, closely enough to
 * catch paper coming apart for a moment (a pop-up's first stretch).
 */
export const JOIN_FROM = 0.01;
export const JOIN_CHECKS = Array.from({ length: 19 }, (_, i) => (i + 1) / 20);
/** Where through a step to look for paper coming apart. */
export const TEAR_SAMPLES = [0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9];
/** Gaps left between the same point of paper, for layers of a stack easing round each other. */
const JOIN_SLACK = 0.002;
/** Points through a step at which the pull is worked out, in between which it's blended. */
export const JOIN_SAMPLES = 40;
const JOIN_ROUNDS = 30;
/** How many times over the points that couldn't be joined are tried again. */
const FILL_ROUNDS = 4;
/**
 * How far joined-up paper may graze through other paper (a sheet's width is 1): seven layers, as the crossing tests
 * allowed until 20 November 2026 (they allow five now), far less than a tear shows.
 */
const GRAZE = 0.005;
/**
 * How much more graze is let by, joining paper up, for each sheet width it has come apart beyond a tear; or,
 * where joining it up less deeply leaves it apart, opened beyond where it's pulled together from.
 */
const GRAZE_PER_TEAR = 0.2;

/** How much of the way to join paper up at a point, tried in turn, as far as passes no deeper through paper than let by. */
const PARTS = [1, 0.75, 0.5, 0.25];

/** How a face is moved to join the paper up: turned by `q` about its middle, then moved by `shift`. */
export interface JoinFix {
  q: Quaternion;
  shift: Vector3;
}

/** For each sample through the step, how each face is moved to join the paper up; null if it stays joined. */
export const joined = new WeakMap<Transition, JoinFix[][] | null>();
export function joinFixes(t: Transition): JoinFix[][] | null {
  if (joined.has(t)) return joined.get(t)!;
  let out: JoinFix[][] | null = null;
  const groups = cornerGroups(t.faces);
  // Torn, or come apart for a while further than it is at either end (where layers lie a little apart anyway).
  let opens = groups.length > 0 && TEAR_SAMPLES.some((s) => apart(rawPose(t, s), groups) > TEAR);
  const ends: [number[], number[]] = groups.length ? [spreads(rawPose(t, 0), groups), spreads(rawPose(t, 1), groups)] : [[], []];
  if (groups.length && !opens) opens = JOIN_CHECKS.some((s) => opened(t, groups, ends, s) > JOIN_FROM);
  if (opens) {
    const fixes: JoinFix[][] = [];
    const whole: boolean[] = [];
    const raws: Vec3[][][] = [];
    const allowed: number[] = [];
    const stretched: number[] = [];
    // How much further apart the same point of paper is in a pose than at either end of the step, at most.
    const left = (pose: Vec3[][]) => Math.max(0, ...spreads(pose, groups).map((d, g) => d - Math.max(ends[0][g], ends[1][g])));
    // How deep the paper joined up whole goes through paper elsewhere in the step, at most, and each point's
    // join made whole, whether it was kept or not.
    let grazes = 0;
    const full: JoinFix[][] = [];
    let warm: JoinFix[] | null = null;
    for (let i = 0; i <= JOIN_SAMPLES; i++) {
      const raw = rawPose(t, i / JOIN_SAMPLES);
      raws.push(raw);
      // Joined up only as far as it can be without passing paper through paper that the faces moving their own
      // ways kept clear of (a flap stood up before it's squashed, say): torn a little rather than tangled. But a
      // graze shows far less than a tear, so the wider the paper has come apart, the more of a graze is let by;
      // and where that still leaves it further apart than it's pulled together from, more again, by how far it
      // has come apart past that (the seal's neck, landing).
      allowed.push(grazeLetBy(t, raw, groups, 0));
      stretched.push(grazeLetBy(t, raw, groups, left(raw)));
      if (i === 0 || i === JOIN_SAMPLES) {
        fixes.push(raw.map(() => ({ q: new Quaternion(), shift: new Vector3() })));
        whole.push(true);
        full.push(fixes[i]);
        continue;
      }
      // Starting from the last sample's fix, as the paper moves on only a little.
      const w = warm;
      // (A copy either way: joining up moves the corners it's given.)
      const start = w ? raw.map((face, f) => applyFix(w[f], face)) : raw.map((face) => face.map((p) => [...p] as Vec3));
      const fitted = joinUp(t.faces, start, groups, raw);
      const fix = fitted.map((face, f) => fixFor(t.faces[f].paper, raw[f], face));
      let depth = 0;
      const posed = (k: number) => raw.map((face, f) => applyFix(partly(fix[f], k), face));
      let part = PARTS.find((k) => (depth = deepest(t, posed(k))) <= allowed[i]) ?? 0;
      if (part < 1 && stretched[i] > allowed[i] && left(posed(part)) > JOIN_FROM) {
        let further = 0;
        const k = PARTS.find((k) => k > part && (further = deepest(t, posed(k))) <= stretched[i]);
        if (k) [part, depth, allowed[i]] = [k, further, stretched[i]];
      }
      fixes.push(fix.map((x) => partly(x, part)));
      whole.push(part === 1);
      full.push(fix);
      if (part === 1) grazes = Math.max(grazes, depth);
      // A join that passes paper through paper has found the paper folded the wrong way round (a face flipped
      // through its neighbour): the next sample starts again from the last one joined up right.
      if (part === 1) warm = fix;
    }
    // Where the paper couldn't be joined up whole: joined again starting from the joins either side blended,
    // or failing that, just those blended, or joined starting from the paper as it moves (a start carried on
    // from the samples before can hold a face the wrong way round: the fox's tail and the lily's back flap,
    // near the end), if that keeps it clear, or grazes no more than a layer deeper than the paper joined up
    // elsewhere in the step (so the step looks no worse for it, only joined: the lily's petal folds came apart
    // for a moment near the end, rather than graze a hair more than a few layers).
    // Again while that fixes more, as each point fixed gives the ones beside it a better start.
    const cold: (JoinFix[] | undefined)[] = [];
    const fromRaw = (i: number) =>
      (cold[i] ??= joinUp(t.faces, raws[i].map((face) => face.map((p) => [...p] as Vec3)), groups, raws[i]).map((face, f) =>
        fixFor(t.faces[f].paper, raws[i][f], face),
      ));
    for (let more = true, round = 0; more && round < FILL_ROUNDS; round++) {
      more = false;
      for (let i = 1; i < JOIN_SAMPLES; i++) {
        if (whole[i]) continue;
        let a = i - 1;
        while (!whole[a]) a--;
        let b = i + 1;
        while (!whole[b]) b++;
        const w = (i - a) / (b - a);
        const raw = raws[i];
        const blend = fixes[a].map((x, f) => ({ q: x.q.clone().slerp(fixes[b][f].q, w), shift: x.shift.clone().lerp(fixes[b][f].shift, w) }));
        const start = raw.map((face, f) => applyFix(blend[f], face));
        const fitted = joinUp(t.faces, start.map((face) => face.map((p) => [...p] as Vec3)), groups, raw);
        const again = fitted.map((face, f) => fixFor(t.faces[f].paper, raw[f], face));
        const now = raw.map((face, f) => applyFix(fixes[i][f], face));
        // Less torn: by how much further apart the paper is than at either end of the step, not how far apart it
        // is, which paper lying apart anyway (a stack's layers at a fold) can set for every join alike, so none
        // would do. The frog's front leg, bending, hung 2 mm off its body for a moment as the site played it (from
        // its file, rounded to a billionth), where joined up whole it grazed a hair over what was let by at first.
        const torn = left(now);
        const limit = Math.max(torn > JOIN_FROM ? stretched[i] : allowed[i], grazes + LAYER_GAP);
        const fits = (x: JoinFix[]) => {
          const pose = raw.map((face, f) => applyFix(x[f], face));
          return deepest(t, pose) <= limit && left(pose) < torn;
        };
        const fix = [again, blend, full[i]].find(fits) ?? (fits(fromRaw(i)) ? fromRaw(i) : undefined);
        if (fix) {
          fixes[i] = fix;
          whole[i] = true;
          more = true;
        }
      }
    }
    out = fixes;
  }
  joined.set(t, out);
  return out;
}

/**
 * How deep paper may graze through paper, joined up in a pose `open` further apart than at either end of the step:
 * as deep as it already goes, or a few layers, and more the further it's come apart (see `joinFixes`).
 */
export function grazeLetBy(t: Transition, raw: Vec3[][], groups: [number, number][][], open: number): number {
  return Math.max(deepest(t, raw), GRAZE + GRAZE_PER_TEAR * Math.max(0, apart(raw, groups) - TEAR, open - JOIN_FROM));
}

/** A fix made only `k` (0–1) of the way. */
function partly({ q, shift }: JoinFix, k: number): JoinFix {
  return { q: new Quaternion().slerp(q, k), shift: shift.clone().multiplyScalar(k) };
}

/** How deep paper goes through paper, at most, in a pose of a transition's faces: how far it would take to clear it. */
export function deepest(t: Transition, pose: Vec3[][]): number {
  const boxes = pose.map(box);
  let most = 0;
  for (let a = 0; a < pose.length; a++) {
    for (let b = a + 1; b < pose.length; b++) {
      if (together(t, a, b) || !overlapping(boxes[a], boxes[b]) || touching(t.faces, a, b)) continue;
      most = Math.max(most, clearanceDepth(pose[a], pose[b]));
    }
  }
  return most;
}

/** A face moved by its fix. */
export function applyFix({ q, shift }: JoinFix, face: Vec3[]): Vec3[] {
  const mid = new Vector3(...centroid(face));
  return face.map((p) => new Vector3(...p).sub(mid).applyQuaternion(q).add(mid).add(shift).toArray() as Vec3);
}

/** The turn about its middle and the move taking a face from `from` to `to`, both its shape on the sheet. */
function fixFor(paper: Vec2[], from: Vec3[], to: Vec3[]): JoinFix {
  const { q } = rigid(paper, from, to);
  const shift = new Vector3(...centroid(to)).sub(new Vector3(...centroid(from)));
  return { q, shift };
}

/** The corners (as [face, corner]) that are one point of paper: on an edge two faces are joined along, at the same place on the sheet. */
export function cornerGroups(faces: FaceTrack[]): [number, number][][] {
  const start: number[] = [];
  let n = 0;
  for (const f of faces) {
    start.push(n);
    n += f.paper.length;
  }
  const root = Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const near = (p: Vec2, q: Vec2) => Math.abs(p[0] - q[0]) < 1e-7 && Math.abs(p[1] - q[1]) < 1e-7;
  const along = (p: Vec2, [a, b]: [Vec2, Vec2]) => {
    const d = [b[0] - a[0], b[1] - a[1]];
    const len = Math.hypot(d[0], d[1]);
    const t = ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (len * len);
    return t > -1e-7 && t < 1 + 1e-7 && Math.abs((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / len < 1e-7;
  };
  for (const { i, j, shared } of sharedEdges(faces)) {
    faces[i].paper.forEach((p, a) => {
      if (!along(p, shared)) return;
      const b = faces[j].paper.findIndex((q) => near(p, q));
      if (b >= 0) root[find(start[i] + a)] = find(start[j] + b);
    });
  }
  const groups = new Map<number, [number, number][]>();
  faces.forEach((f, i) =>
    f.paper.forEach((_, c) => {
      const r = find(start[i] + c);
      const g = groups.get(r);
      if (g) g.push([i, c]);
      else groups.set(r, [[i, c]]);
    }),
  );
  return [...groups.values()].filter((g) => g.length > 1);
}

/** How far the furthest corner of a group is from where its group is on average. */
export function apart(pose: Vec3[][], groups: [number, number][][]): number {
  return Math.max(0, ...spreads(pose, groups));
}

/** For each group of corners, how far its furthest corner is from where the group is on average. */
export function spreads(pose: Vec3[][], groups: [number, number][][]): number[] {
  return groups.map((g) => {
    const m = centroid(g.map(([f, c]) => pose[f][c]));
    let most = 0;
    for (const [f, c] of g) most = Math.max(most, Math.hypot(pose[f][c][0] - m[0], pose[f][c][1] - m[1], pose[f][c][2] - m[2]));
    return most;
  });
}

/** How much further apart the same point of paper comes `s` of the way through a step than at either end, at most. */
export function opened(t: Transition, groups: [number, number][][], ends: [number[], number[]], s: number): number {
  return Math.max(0, ...spreads(rawPose(t, s), groups).map((d, g) => d - Math.max(ends[0][g], ends[1][g])));
}

/**
 * The paper joined up: in turn, each point of paper drawn together to where its corners are on average (within
 * a layer's easing), and each face set rigidly where its corners best fit. Paper that stays where it is through
 * the step (`raw` shows where) stays put, and the moving paper comes to it. Faces end rigid, their corners
 * close to joined.
 */
export function joinUp(faces: FaceTrack[], pose: Vec3[][], groups: [number, number][][], raw: Vec3[][]): Vec3[][] {
  const at = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < SAME;
  // Paper where it starts and ends; and of that, paper in place now too (a stage can lift paper out of the way
  // and put it back). Paper lifted like that is held where it is, unless it's joined to paper in place: then it
  // comes back to that.
  const ends = faces.map((f) => f.before.every((p, c) => at(p, f.after[c])));
  const now = faces.map((f, i) => ends[i] && f.before.every((p, c) => at(p, raw[i][c])));
  const besideNow = faces.map(() => false);
  for (const g of groups) if (g.some(([f]) => now[f])) for (const [f] of g) besideNow[f] = true;
  const still = faces.map((_, i) => now[i] || (ends[i] && !besideNow[i]));
  let x = pose.map((face, i) => (still[i] ? raw[i] : face));
  for (let k = 0; k < JOIN_ROUNDS; k++) {
    drawTogether(x, groups, still);
    x = faces.map((f, i) => (still[i] ? raw[i] : fitFace(f.paper, x[i])));
  }
  return x;
}

function drawTogether(pose: Vec3[][], groups: [number, number][][], still: boolean[]) {
  for (const g of groups) {
    const held = g.filter(([f]) => still[f]);
    const m = centroid((held.length ? held : g).map(([f, c]) => pose[f][c]));
    for (const [f, c] of g) {
      if (still[f]) continue;
      const p = pose[f][c];
      const d = Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]);
      if (d <= JOIN_SLACK) continue;
      const k = JOIN_SLACK / d;
      pose[f][c] = [m[0] + (p[0] - m[0]) * k, m[1] + (p[1] - m[1]) * k, m[2] + (p[2] - m[2]) * k];
    }
  }
}

/** A face's shape on the sheet placed rigidly where it best fits `to`: facing the way `to` does, turned to match it. */
function fitFace(paper: Vec2[], to: Vec3[]): Vec3[] {
  const flat = paper.map(([u, v]) => new Vector3(u, 0, v));
  const target = to.map((p) => new Vector3(...p));
  const nFrom = new Vector3(...areaNormal(paper.map(([u, v]): Vec3 => [u, 0, v])));
  const nTo = new Vector3(...areaNormal(to));
  if (nTo.lengthSq() < 1e-12) return to;
  nFrom.normalize();
  nTo.normalize();
  const from0 = new Vector3(...centroid(flat.map((p) => p.toArray())));
  const to0 = new Vector3(...centroid(to));
  const face = new Quaternion().setFromUnitVectors(nFrom, nTo);
  const a = flat.map((p) => p.clone().sub(from0).applyQuaternion(face));
  const b = target.map((p) => p.clone().sub(to0));
  let cross = 0;
  let dot = 0;
  a.forEach((p, i) => {
    cross += nTo.dot(new Vector3().crossVectors(p, b[i]));
    dot += p.dot(b[i]);
  });
  const turn = new Quaternion().setFromAxisAngle(nTo, Math.atan2(cross, dot));
  return a.map((p) => p.applyQuaternion(turn).add(to0).toArray() as Vec3);
}
