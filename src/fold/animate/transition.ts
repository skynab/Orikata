import { Matrix4, Quaternion, Vector3 } from 'three';
import { box, clearanceAt, clearanceDepth, cornerKeys, overlapping } from '../cross3d';
import { facePositions, framesOf, LAYER_GAP } from '../frames';
import { bentOnTheWay, type Op, select } from '../ops';
import { inside } from '../select';
import { sheetOf } from '../sheets';
import type { FoldFrame, OrigamiModel, Vec2, Vec3 } from '../types';
import { cutsOf, sharedEdges } from './hinges';
import { cornerGroups, deepest, JOIN_SAMPLES, spreads, TEAR } from './joined';
import { WAY_SAMPLES, withWayMade } from './make-way';
import { affine, move, raised, rigid, screwsFor } from './motion';
import { deepestThrough, depthThrough, moving, tornBy } from './moving';
import { passesThrough, poseAt, rawPose, together } from './pose';
import { stepTransition } from './steps';
import { type FaceTrack, type Motion, SAME, SLACK, type Transition } from './types';

/**
 * Searching for a way from one frame to the next: the faces' own moves, paper lifted out of the way, staged moves,
 * and judging each by how deep paper goes through paper and how far it comes apart.
 */

/** Transitions already worked out, by the frames they go between: the viewer, guides and camera all ask. */
export const known = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new WeakMap<FoldFrame, WeakMap<FoldFrame, Transition>>());
// (Frames made for a stage are new each time, so the stage depth needn't be part of the key.)

/**
 * How the paper gets from `from` to `to`. `makeWay` lets separate paper lift out of the way, `stage` lets a
 * compound fold lift its moving paper first, and `check` judges a way that goes deep again as the checks would (see
 * `checked`): all on unless asked otherwise. A fold bent on the way is guided by its rigid motion, which is never
 * played: judged again, the crane's neck took a rigid way that bent worse (0.0037 to 0.0070), so it asks for none.
 */
export function transition(from: FoldFrame, to: FoldFrame, { makeWay = true, stage = true, check = true } = {}): Transition {
  return transitionStaged(from, to, makeWay, stage ? STAGES : 0, check);
}

/** How many times over a step can be split into stages (a stage can itself be staged). */
const STAGES = 2;
/** How much deeper staged paper may cut than paper going straight there, whatever that cuts: a few layers. */
const DEEPER = 0.005;

function transitionStaged(from: FoldFrame, to: FoldFrame, makeWay: boolean, stages: number, check = true): Transition {
  const cache = known[(makeWay ? 1 : 0) + (makeWay && stages ? 2 : 0) + (makeWay && stages && !check ? 4 : 0)];
  let byTo = cache.get(from);
  if (!byTo) cache.set(from, (byTo = new WeakMap()));
  let t = byTo.get(to);
  if (!t) byTo.set(to, (t = workOut(from, to, makeWay, stages, check)));
  return t;
}

function workOut(from: FoldFrame, to: FoldFrame, makeWay: boolean, stages: number, check = true): Transition {
  if (to.soft?.length) return blended(from, to);
  const t = moving(from, to);
  if (!makeWay) return t;
  const made = withWayMade(t);
  // With paper that can get out of the way, the way round that goes through it may be the better one.
  let best = made;
  let fewest = passesThrough(made, WAY_SAMPLES);
  if (!fewest) return stoodFirst(from, to, t, stages, made);
  const yielding = withWayMade(moving(from, to, { yielding: true }));
  const y = passesThrough(yielding, WAY_SAMPLES);
  if (y < fewest) [best, fewest] = [yielding, y];
  if (fewest && stages) {
    // Judged by how deep paper goes through, closely: staged moves are quicker, and slip through in a moment.
    // Not if staging pulls joined paper apart: paper lifted out of the way and put back, its neighbours left.
    // Nor if it cuts much deeper at its deepest (twice as deep, and by more than a few layers): a few faces well
    // through each other show more than many grazing, as the boat's second squash would, staged.
    let deepest = depthThrough(best);
    let cut = deepestThrough(best);
    const torn = tornBy(best);
    for (const staged of stagedWays(from, to, t, stages - 1)) {
      const way = staged();
      if (!way) continue;
      const d = depthThrough(way, deepest);
      if (d >= deepest || tornBy(way) > Math.max(torn, TEAR / 2)) continue;
      const c = deepestThrough(way);
      if (c <= Math.max(2 * cut, cut + DEEPER)) [best, deepest, cut] = [way, d, c];
      if (!deepest) break;
    }
  }
  const found = stoodFirst(from, to, t, stages, best);
  return check ? checked(t, stages, found) : found;
}

/**
 * The way found, unless it passes paper through paper deeper than the checks let by, judged as they judge it (see
 * `asChecked`), and another of its ways goes clearly less deep, torn no further. The animator's own judges look at
 * the paper as it moves, not joined up, at a few points, and leave out faces meeting at a corner, where a point can
 * be tucked through what it meets: to them the crow's head went as deep hinged as staged, where the checks found
 * the hinged way under the limit and the staged one over it (27 November 2026).
 */
function checked(t: Transition, stages: number, best: Transition): Transition {
  // Only for the step as a whole, not each stage of a staged way; first a quick look, at every fourth point.
  if (stages !== STAGES || asChecked(best, 4, false).depth <= CHECKED / 2) return best;
  let drawn = asChecked(best);
  if (drawn.depth <= CHECKED) return best;
  // The ways already worked out (joining each up is what costs: staged ways too made the frog five times slower).
  // (Often the same list, worked out afresh each time it's asked for.)
  const ways = [...new Set([t, ...(t.others?.() ?? []), ...(best.others && best.others !== t.others ? best.others() : [])])];
  for (const way of ways) {
    // Joined up only if it looks clearly shallower as it moves, which costs far less to look at.
    if (way === best || asChecked(way, 2, false, false).depth >= drawn.depth - LAYER_GAP) continue;
    const d = asChecked(way);
    if (d.depth < drawn.depth - LAYER_GAP && d.apart <= Math.max(drawn.apart, TEAR)) [best, drawn] = [way, d];
  }
  return best;
}

/** How deep paper may pass through paper as a step plays, judged as the checks judge it: `GRAZE` in models/known-clipping.ts. */
const CHECKED = 0.0035;

/**
 * How a transition looks to the checks (`crossings` in collisions.ts, with faces joined only along a crease): how
 * deep paper passes through paper as it's drawn, faces meeting at a corner too but for right beside it, and how much
 * further apart the same point of paper comes than at either end, at the most; at the points the joins are worked
 * out at and between them.
 */
function asChecked(t: Transition, every = 1, parting = true, joined = true): { depth: number; apart: number } {
  const posed = joined ? poseAt : rawPose;
  const groups = parting ? cornerGroups(t.faces) : [];
  const keys = t.faces.map((f) => cornerKeys(f.paper));
  const ends = groups.length ? [spreads(poseAt(t, 0), groups), spreads(poseAt(t, 1), groups)] : [[], []];
  let [depth, apart] = [0, 0];
  for (let i = every; i < 2 * JOIN_SAMPLES; i += every) {
    const pose = posed(t, i / (2 * JOIN_SAMPLES));
    const boxes = pose.map(box);
    for (let a = 0; a < pose.length; a++) {
      for (let b = a + 1; b < pose.length; b++) {
        if (together(t, a, b) || !overlapping(boxes[a], boxes[b])) continue;
        let shared = 0;
        for (const key of keys[a]) if (keys[b].has(key)) shared++;
        if (shared >= 2) continue;
        if (!shared) {
          depth = Math.max(depth, clearanceDepth(pose[a], pose[b]));
          continue;
        }
        const hit = clearanceAt(pose[a], pose[b]);
        if (hit && hit.depth > depth && !besideCorner(hit.at, pose[a], pose[b], t.faces[a].paper, t.faces[b].paper)) depth = hit.depth;
      }
    }
    if (groups.length) apart = Math.max(apart, ...spreads(pose, groups).map((d, g) => d - Math.max(ends[0][g], ends[1][g])));
  }
  return { depth, apart };
}

/**
 * Whether a crossing at `at` is within 3 mm (on a 15 cm sheet) of the corner two faces share, where either has it:
 * their layers' offset where they're joined, not one passing through the other (as `NEAR_JOIN` in collisions.ts).
 */
function besideCorner(at: Vec3, a: Vec3[], b: Vec3[], pa: Vec2[], pb: Vec2[]): boolean {
  const key = (q: Vec2) => `${q[0].toFixed(6)},${q[1].toFixed(6)}`;
  const i = pa.findIndex((q) => pb.some((r) => key(r) === key(q)));
  if (i < 0) return false;
  const j = pb.findIndex((r) => key(r) === key(pa[i]));
  return [a[i], j >= 0 ? b[j] : null].some((c) => !!c && Math.hypot(at[0] - c[0], at[1] - c[1], at[2] - c[2]) < 0.02);
}

/**
 * Paper torn apart by the faces' own moves is joined up as it's drawn (see `joinFixes`), and the joins can hold it
 * the way it started all through the step, letting go only as it ends, where it jumps into place through whatever's
 * in the way: the lily's petal folds, 6 mm through in the last fortieth of the step. (Joined up from the end back
 * instead, they hold it the way it ends all through: the two never meet.) Where the paper jumps like that, judged
 * by the paper as it's drawn, closely, standing the moving paper up first can be better, where the faces all meet
 * at a point and so never count as passing through each other in `workOut`. `best` is the way found so far, `t`
 * the faces' own moves.
 */
function stoodFirst(from: FoldFrame, to: FoldFrame, t: Transition, stages: number, best: Transition): Transition {
  if (!stages || best.path || !jumps(best)) return best;
  let drawn = asDrawn(best);
  // Its other ways of moving too (see `Transition.others`), where there's no flap to stand up first, or none helps:
  // a pinwheel's corners pulled out as its end squashes are joined to the paper staying put along several creases.
  const ways = [...stagedWays(from, to, t, stages - 1), ...(best.others?.() ?? []).map((w) => () => w)];
  for (const staged of ways) {
    const way = staged();
    if (!way) continue;
    const d = asDrawn(way);
    // Clearly less deep and torn no further, or no deeper and either clearly less torn or not jumping at all.
    const shallower = d.depth < drawn.depth - DEEPER && d.apart <= Math.max(drawn.apart, TEAR);
    const noDeeper = d.depth <= drawn.depth + LAYER_GAP;
    const joined = noDeeper && d.apart < drawn.apart - TEAR;
    const smooth = noDeeper && d.apart <= Math.max(drawn.apart, TEAR) && !jumps(way);
    if (shallower || joined || smooth) [best, drawn] = [way, d];
  }
  return best;
}

/**
 * Whether paper jumps as it's drawn, in the last or first half of a fortieth of the step, where the joins (see
 * `joinFixes`) let go of it or take hold: further than `JUMP`.
 */
function jumps(t: Transition): boolean {
  const h = 1 / (2 * JOIN_SAMPLES);
  const moved = (a: Vec3[][], b: Vec3[][]) => Math.max(...a.flatMap((face, f) => face.map((p, c) => Math.hypot(p[0] - b[f][c][0], p[1] - b[f][c][1], p[2] - b[f][c][2]))));
  return moved(poseAt(t, 1 - h), poseAt(t, 1)) > JUMP || moved(poseAt(t, 0), poseAt(t, h)) > JUMP;
}

/**
 * How far a corner may move in an eightieth of a step, as it's drawn, before it counts as jumping: a flap's tip half
 * a sheet out, turning right over, moves two hundredths.
 */
const JUMP = 0.08;

/**
 * How a transition looks as it's drawn, joins and all: how deep paper passes through paper (faces sharing no
 * corner), and how much further apart the same point of paper comes than at either end, at the most.
 */
function asDrawn(t: Transition): { depth: number; apart: number } {
  const groups = cornerGroups(t.faces);
  // Between and at the points the joins are worked out at (see `joinFixes`): where paper jumps, it's between them.
  const poses = Array.from({ length: 2 * JOIN_SAMPLES - 1 }, (_, i) => poseAt(t, (i + 1) / (2 * JOIN_SAMPLES)));
  const ends = groups.length ? [spreads(poseAt(t, 0), groups), spreads(poseAt(t, 1), groups)] : [[], []];
  let [depth, apart] = [0, 0];
  for (const pose of poses) {
    depth = Math.max(depth, deepest(t, pose));
    if (groups.length) apart = Math.max(apart, ...spreads(pose, groups).map((d, g) => d - Math.max(ends[0][g], ends[1][g])));
  }
  return { depth, apart };
}

/** Into a bent frame (see Transition.blend), all as one motion. */
function blended(from: FoldFrame, to: FoldFrame): Transition {
  const fromPositions = facePositions(from);
  const toPositions = facePositions(to);
  const faces = to.faces_vertices.map((face, f): FaceTrack => {
    const parent = to.faces_parent?.[f] ?? f;
    const paper = face.map((v) => to.vertices_paper[v]);
    const toWorld = affine(from.faces_vertices[parent].map((v) => from.vertices_paper[v]), fromPositions[parent]);
    return { paper, before: paper.map(toWorld), after: toPositions[f], motion: 0 };
  });
  cutsOf.set(faces, to.cuts ?? from.cuts ?? []);
  const still: Motion = { axis: new Vector3(0, 1, 0), angle: 0, pivot: new Vector3(), shift: new Vector3(), lift: 0 };
  const moves = faces.map((f) => {
    const { q, t } = rigid(f.paper, f.before, f.after);
    return screwsFor(q, t)[0];
  });
  return { faces, motions: [still], blend: { moves, vertices: to.faces_vertices } };
}

/**
 * Each face making its own move, straight from where its paper was to where it ends up. For folding a pile of
 * units the same way as one already made (`copy`), a step that skips ahead, and for any step moving more than
 * `SEPARATELY` faces, as a kusudama's sixty petals put together: working out a joined-up motion for hundreds of
 * faces at once takes seconds.
 */
const SEPARATELY = 400;

/** How the paper gets from one frame to the next: as `transition`, or face by face when very many faces move. */
export function transitionBetween(from: FoldFrame, to: FoldFrame, { check = true } = {}): Transition {
  if (to.faces_vertices.length <= SEPARATELY || to.soft?.length) return transition(from, to, { check });
  // Counting only the faces that move: one petal of the kusudama closing into a cone, the rest lying still, is a
  // few faces' joined-up motion, not sixty petals'.
  const own = separately(from, to);
  const still = (m: Motion) => Math.abs(m.angle) < 1e-9 && m.shift.length() < SLACK;
  return own.faces.filter((f) => !still(own.motions[f.motion])).length > SEPARATELY ? own : transition(from, to, { check });
}

function separately(from: FoldFrame, to: FoldFrame): Transition {
  const fromPositions = facePositions(from);
  const toPositions = facePositions(to);
  const motions: Motion[] = [];
  const faces = to.faces_vertices.map((face, f): FaceTrack => {
    const parent = to.faces_parent?.[f] ?? f;
    const paper = face.map((v) => to.vertices_paper[v]);
    const before = paper.map(affine(from.faces_vertices[parent].map((v) => from.vertices_paper[v]), fromPositions[parent]));
    const { q, t } = rigid(paper, before, toPositions[f]);
    return { paper, before, after: toPositions[f], motion: motions.push(screwsFor(q, t)[0]) - 1 };
  });
  cutsOf.set(faces, to.cuts ?? from.cuts ?? []);
  return { faces, motions };
}

/**
 * Paper pressed flat (`settle`): each face making its own rigid move (a screw) from where it lay to where it's pressed,
 * nearly straight down, drawn as it is. A chain of links each slid into the last, stacked up as they were put
 * together, comes down from up to 400 layers high, and the joins took the gaps the stack started with (layers folded
 * round each other a hundred layers apart) for tears and pulled them together, tilting the links 17° and through each
 * other by 32 layers (the rainbow chain, December 2026). Pressed each face its own way, paper joined at both ends
 * stays joined to within a layer, and layers in order stay in order.
 */
export function pressed(from: FoldFrame, to: FoldFrame): Transition {
  return { ...separately(from, to), asIs: true };
}

/** Whether a step only folds more units like one already made. */
export const copies = (op: Op): boolean => op.op === 'copy' || (op.op === 'together' && op.ops.every(copies));

/**
 * Folding more units like one already made (`copy`): each copy folds just as the first unit did, step by step,
 * then goes to its place, lifted clear of the rest. Units take turns, from the top of the pile, each turn taking
 * `TURN` of the step (more when there are few), starting evenly through the rest of it.
 */
export function foldedLikeTheFirst(model: OrigamiModel, k: number, op: Op): Transition {
  const frames = framesOf(model);
  const [from, to] = [frames[k - 1], frames[k]];
  // Each copy's unit, and its turn: copies made together (the first of each copy's list, say) fold together.
  const sourceOf = new Map<number, number>();
  const turnOf = new Map<number, number>();
  const collect = (o: Op): void => {
    if (o.op === 'copy')
      o.to.forEach((t, n) => {
        sourceOf.set(t, o.from);
        turnOf.set(t, n);
      });
    else if (o.op === 'together') o.ops.forEach(collect);
  };
  collect(op);
  const history = Array.from({ length: k - 1 }, (_, j) => stepTransition(model, j + 1));
  const fromPositions = facePositions(from);
  const toPositions = facePositions(to);
  const origin = (n: number) => model.sheets[n]?.origin ?? [0, 0];
  const faces = to.faces_vertices.map((face, f): FaceTrack => {
    const paper = face.map((v) => to.vertices_paper[v]);
    const parent = to.faces_parent?.[f] ?? f;
    const before = paper.map(affine(from.faces_vertices[parent].map((v) => from.vertices_paper[v]), fromPositions[parent]));
    return { paper, before, after: toPositions[f], motion: 0 };
  });
  cutsOf.set(faces, to.cuts ?? from.cuts ?? []);
  const still: Motion = { axis: new Vector3(0, 1, 0), angle: 0, pivot: new Vector3(), shift: new Vector3(), lift: 0 };
  if (!history.length) return { faces, motions: [still] };

  // Each copied face: its unit, the same paper on the unit it copies, and that paper's face before this step and
  // in each step before it (following faces back).
  const copied = faces.map((f) => {
    const unit = sheetOf(model.sheets, f.paper);
    const source = sourceOf.get(unit);
    if (source === undefined) return null;
    const [tu, tv] = origin(unit);
    const [su, sv] = origin(source);
    const paper = f.paper.map(([u, v]): Vec2 => [u - tu + su, v - tv + sv]);
    const c: Vec2 = [paper.reduce((sum, p) => sum + p[0], 0) / paper.length, paper.reduce((sum, p) => sum + p[1], 0) / paper.length];
    let face = from.faces_vertices.findIndex((g) => inside(g.map((v) => from.vertices_paper[v]), c));
    if (face < 0) return null;
    const ancestors: number[] = [];
    for (let j = k - 1; j >= 1; j--) {
      ancestors[j - 1] = face;
      face = frames[j].faces_parent?.[face] ?? face;
    }
    return { unit, paper, ancestors };
  });
  // Turns go from the top of the pile, the last copies first.
  const turns = [...new Set(turnOf.values())].sort((a, b) => b - a);
  const turn = Math.min(1, Math.max(TURN, 2 / turns.length));
  const startOf = (unit: number) => {
    const j = turns.indexOf(turnOf.get(unit)!);
    return turns.length > 1 ? (j / (turns.length - 1)) * (1 - turn) : 0;
  };

  // Where the first unit's paper is `tau` of the way through its folding, each step played as it was. Moments are
  // rounded to `MOMENTS` a step and their poses kept, as many units fold at once and each frame asks again.
  const poses = new Map<number, Vec3[][]>();
  // A fold bent on the way plays through its bent frames' triangles, not the faces it ends with: each corner of a
  // copied face follows the triangle its paper lies in, and the face, which keeps its shape, is set as near those
  // places as it goes (`fitted`); placed at them, a face across bent triangles stretched. Followed as the face it ends as, a copy's paper went to the triangle
  // numbered as that face was, anywhere on the unit: the chrysanthemum's copies half a sheet apart (November 2026).
  const bent = history.map((_, j) => !!(bentOnTheWay(model.steps[j].op) && model.steps[j].via?.length));
  const triangles = new Map<string, number[]>();
  const trianglesOf = (i: number, j: number): number[] => {
    const key = `${i} ${j}`;
    let out = triangles.get(key);
    if (!out) triangles.set(key, (out = copied[i]!.paper.map((p) => within(history[j].faces, p))));
    return out;
  };
  const sourceAt = (i: number, tau: number): Vec3[] => {
    const c = copied[i]!;
    const x = Math.min(history.length - 1e-9, Math.round(tau * history.length * MOMENTS) / MOMENTS);
    const j = Math.floor(x);
    let pose = poses.get(x);
    if (!pose) poses.set(x, (pose = poseAt(history[j], x - j)));
    if (bent[j]) return fitted(c.paper, c.paper.map((p, n) => affine(history[j].faces[trianglesOf(i, j)[n]].paper, pose[trianglesOf(i, j)[n]])(p)));
    const a = c.ancestors[j];
    return c.paper.map(affine(history[j].faces[a].paper, pose[a]));
  };
  // Each face moves along from where the first unit's paper was to where its own is: the same for all its corners.
  const offsets = faces.map((f, i) => {
    if (!copied[i]) return null;
    const [s0, s1] = [sourceAt(i, 0)[0], sourceAt(i, 1)[0]];
    return { start: f.before[0].map((x, d) => x - s0[d]) as Vec3, end: f.after[0].map((x, d) => x - s1[d]) as Vec3 };
  });
  const replay = (s: number): Vec3[][] => faces.map((f, i) => {
      const c = copied[i];
      const o = offsets[i];
      if (!c || !o) return f.before;
      const tau = Math.max(0, Math.min(1, (s - startOf(c.unit)) / turn));
      if (tau <= 0) return f.before;
      if (tau >= 1) return f.after;
      const rise = TURN_LIFT * raised(tau);
      return sourceAt(i, tau).map((p): Vec3 => [0, 1, 2].map((d) => p[d] + o.start[d] + (o.end[d] - o.start[d]) * tau + (d === 1 ? rise : 0)) as Vec3);
    });
  return { faces, motions: [still], replay };
}

/**
 * Putting units together (`assemble`), as you would by hand: each unit placed this step goes first to a spot just
 * outside its place, out from the middle of everything put together so far, then slides straight in. Going
 * straight to its place, a unit would cut through the ones already there. A unit is moved as one when it keeps
 * its shape; one bent as it's placed moves face by face.
 */
export function comingIn(model: OrigamiModel, k: number, op: Extract<Op, { op: 'assemble' }>): Transition {
  const frames = framesOf(model);
  const [from, to] = [frames[k - 1], frames[k]];
  const fromPositions = facePositions(from);
  const toPositions = facePositions(to);
  const faces = to.faces_vertices.map((face, f): FaceTrack => {
    const paper = face.map((v) => to.vertices_paper[v]);
    const parent = to.faces_parent?.[f] ?? f;
    const before = paper.map(affine(from.faces_vertices[parent].map((v) => from.vertices_paper[v]), fromPositions[parent]));
    return { paper, before, after: toPositions[f], motion: 0 };
  });
  cutsOf.set(faces, to.cuts ?? from.cuts ?? []);
  const still: Motion = { axis: new Vector3(0, 1, 0), angle: 0, pivot: new Vector3(), shift: new Vector3(), lift: 0 };

  // The units placed this step, and everything placed in the run of assembly steps so far.
  const pick = (only: Parameters<typeof select>[0]) => select(only, { frame: to, sheets: model.sheets });
  const placing = op.pieces.filter((p) => p.pose).map((p) => pick(p.only));
  const run: Op[] = [op];
  for (let j = k - 1; j >= 1 && model.steps[j - 1].op?.op === 'assemble'; j--) run.push(model.steps[j - 1].op!);
  const placed = run.flatMap((o) => (o.op === 'assemble' ? o.pieces.filter((p) => p.pose).map((p) => pick(p.only)) : []));
  const unitOf = faces.map((f) => placing.findLastIndex((test) => test(f.paper)));
  const middle = (pts: Vec3[]): Vec3 => [0, 1, 2].map((d) => pts.reduce((sum, p) => sum + p[d], 0) / pts.length) as Vec3;
  const centre = middle(faces.filter((f) => placed.some((test) => test(f.paper))).flatMap((f) => f.after));

  // Each unit's way in: out from the middle, as far as the unit is across.
  const ways = placing.map((_, u) => {
    const pts = faces.filter((_, i) => unitOf[i] === u).flatMap((f) => f.after);
    if (!pts.length) return null;
    const c = middle(pts);
    const out = new Vector3(c[0] - centre[0], c[1] - centre[1], c[2] - centre[2]);
    if (out.lengthSq() < 1e-12) out.set(0, 1, 0);
    const across = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
    return out.normalize().multiplyScalar(COME_IN * across);
  });
  // Each face's move to just outside its place. A unit bent into shape as it's placed moves as one, as its biggest
  // piece that keeps its shape does (the most faces moving alike), and each face bends into place as it goes, by
  // its own move relative to that piece: a face turning about a crease with that piece stays joined to it. Each face
  // moving its own way, a unit bent as it came in came apart in the air, and joined up again, it was held flat as it
  // started until the very end, then jumped into shape (the kusudama's flowers, a third of a sheet apart).
  const outsideOf = (i: number, way: Vector3) => faces[i].after.map((p): Vec3 => [p[0] + way.x, p[1] + way.y, p[2] + way.z]);
  const own = faces.map((f, i) => {
    const way = ways[unitOf[i]];
    return unitOf[i] < 0 || !way ? null : rigid(f.paper, f.before, outsideOf(i, way));
  });
  const alike = (a: { q: Quaternion; t: Vector3 }, b: { q: Quaternion; t: Vector3 }) => Math.abs(a.q.dot(b.q)) > 1 - 1e-9 && a.t.distanceTo(b.t) < SAME;
  const whole = placing.map((_, u) => {
    const mine = own.flatMap((x, i) => (x && unitOf[i] === u ? [x] : []));
    let best = mine[0];
    let most = 0;
    for (const x of mine) {
      const n = mine.filter((y) => alike(x, y)).length;
      if (n > most) [best, most] = [x, n];
    }
    return best ? { ...best, motion: screwsFor(best.q, best.t)[0] } : null;
  });
  const moves = faces.map((f, i) => {
    const way = ways[unitOf[i]];
    const unit = whole[unitOf[i]];
    if (unitOf[i] < 0 || !way || !unit) return null;
    // Where it ends, as the unit's piece that keeps its shape sees it.
    const back = unit.q.clone().invert();
    const there = outsideOf(i, way).map((p) => new Vector3(...p).sub(unit.t).applyQuaternion(back).toArray() as Vec3);
    const { q, t } = rigid(f.paper, f.before, there);
    return { unit: unit.motion, bend: screwsFor(q, t)[0], way };
  });
  const replay = (s: number): Vec3[][] =>
    faces.map((f, i) => {
      const m = moves[i];
      if (!m) return f.before.map((p, c) => [0, 1, 2].map((d) => p[d] + (f.after[c][d] - p[d]) * s) as Vec3);
      if (s < ARRIVE) return f.before.map((p) => move(m.unit, move(m.bend, p, s / ARRIVE), s / ARRIVE));
      const left = (1 - s) / (1 - ARRIVE);
      return f.after.map((p): Vec3 => [p[0] + m.way.x * left, p[1] + m.way.y * left, p[2] + m.way.z * left]);
    });
  return { faces, motions: [still], replay };
}

/** How far out a unit comes in from, for its size, and how much of the step it takes to get there before sliding in. */
const COME_IN = 0.8;
const ARRIVE = 0.65;

/** How much of a step each unit of a pile takes to fold, at least, and how high it's lifted as it goes. */
const TURN = 0.3;
const TURN_LIFT = 0.3;
/** How finely a copy's folding is played: the first unit's poses at this many moments a step. */
const MOMENTS = 40;

/**
 * Paper (a flat face, on the sheet) set rigidly as near to `at` (where each of its corners should be) as it goes: about
 * their middle, in the plane they lie closest to (by Newell's normal), turned to fit best, and not mirrored.
 */
export function fitted(paper: Vec2[], at: Vec3[]): Vec3[] {
  const n = paper.length;
  const P = [0, 1].map((d) => paper.reduce((a, q) => a + q[d], 0) / n);
  const C = [0, 1, 2].map((d) => at.reduce((a, q) => a + q[d], 0) / n);
  const normal = new Vector3();
  at.forEach((a, m) => {
    const b = at[(m + 1) % n];
    normal.x += (a[1] - b[1]) * (a[2] + b[2]);
    normal.y += (a[2] - b[2]) * (a[0] + b[0]);
    normal.z += (a[0] - b[0]) * (a[1] + b[1]);
  });
  if (normal.lengthSq() < 1e-24) return at;
  normal.normalize();
  const e1 = new Vector3(at[0][0] - C[0], at[0][1] - C[1], at[0][2] - C[2]);
  e1.addScaledVector(normal, -e1.dot(normal));
  if (e1.lengthSq() < 1e-24) return at;
  e1.normalize();
  // Newell's normal winds as the corners do, so the paper's own winding says which way round the plane is.
  const area = paper.reduce((a, q, m) => a + q[0] * paper[(m + 1) % n][1] - paper[(m + 1) % n][0] * q[1], 0);
  const e2 = new Vector3().crossVectors(normal, e1).multiplyScalar(area < 0 ? -1 : 1);
  const m2 = at.map((q) => {
    const v = new Vector3(q[0] - C[0], q[1] - C[1], q[2] - C[2]);
    return [v.dot(e1), v.dot(e2)];
  });
  let [dot, crs] = [0, 0];
  paper.forEach((q, k) => {
    const [x, y] = [q[0] - P[0], q[1] - P[1]];
    dot += x * m2[k][0] + y * m2[k][1];
    crs += x * m2[k][1] - y * m2[k][0];
  });
  const th = Math.atan2(crs, dot);
  const [co, si] = [Math.cos(th), Math.sin(th)];
  return paper.map((q) => {
    const [x, y] = [q[0] - P[0], q[1] - P[1]];
    const [a, b] = [co * x - si * y, si * x + co * y];
    return [0, 1, 2].map((d) => C[d] + a * e1.getComponent(d) + b * e2.getComponent(d)) as Vec3;
  });
}

/** The face whose paper `p` lies in, or nearest to lying in (on an edge, rounding either way). */
export function within(faces: FaceTrack[], p: Vec2): number {
  let best = 0;
  let most = -Infinity;
  faces.forEach((f, n) => {
    // How far inside its least side the point is, on a convex face.
    const q = f.paper;
    const turn = Math.sign(q.reduce((a, v, m) => a + (v[0] * q[(m + 1) % q.length][1] - q[(m + 1) % q.length][0] * v[1]), 0)) || 1;
    let least = Infinity;
    for (let m = 0; m < q.length; m++) {
      const [a, b] = [q[m], q[(m + 1) % q.length]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      least = Math.min(least, (turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))) / len);
    }
    if (least > most) [most, best] = [least, n];
  });
  return best;
}

export function blendedPose(t: Transition, s: number): Vec3[][] {
  const { moves, vertices } = t.blend!;
  const sum = new Map<number, { p: Vec3; n: number }>();
  t.faces.forEach((f, i) =>
    f.before.forEach((p, c) => {
      const out = move(moves[i], p, s);
      const e = sum.get(vertices[i][c]);
      if (!e) sum.set(vertices[i][c], { p: out, n: 1 });
      else {
        e.p = [e.p[0] + out[0], e.p[1] + out[1], e.p[2] + out[2]];
        e.n++;
      }
    }),
  );
  return vertices.map((face) =>
    face.map((v) => {
      const { p, n } = sum.get(v)!;
      return [p[0] / n, p[1] / n, p[2] / n] as Vec3;
    }),
  );
}

/**
 * A compound fold played in two stages, as you'd do it: the paper that moves first lifts off as one about the
 * line where it joins the paper staying put (a flap stood up before it's squashed), then each part goes to
 * its place from there. One way for each way of lifting it; none if the moving paper isn't joined along one line.
 */
function stagedWays(from: FoldFrame, to: FoldFrame, t: Transition, stages: number): (() => Transition | null)[] {
  const put = t.motions.map((m) => !m.angle && m.shift.length() < SLACK);
  const moving = t.faces.map((f) => !put[f.motion]);
  if (!moving.some(Boolean) || moving.every(Boolean)) return [];
  // Each joint between faces, where it is before the step.
  const joints = sharedEdges(t.faces).map(({ i, j, shared }) => {
    const place = affine(t.faces[i].paper, t.faces[i].before);
    return { i, j, ends: shared.map((q) => new Vector3(...place(q))) };
  });
  // A hinge is a line through a joint between moving and staying paper. The paper lifted about it is all
  // that's joined to the moving paper other than along it (a whole flap, parts of which end where they began),
  // so long as that isn't everything.
  const hinges: { a: Vector3; axis: Vector3; lifted: boolean[] }[] = [];
  for (const { i, j, ends } of joints) {
    if (moving[i] === moving[j]) continue;
    // Hinges are lines on the table: stacked layers' joints along one differ only by the gaps between layers.
    const [a, b] = ends;
    const axis = b.clone().sub(a).setY(0);
    if (axis.length() < 1e-6) continue;
    axis.normalize();
    const flat = (p: Vector3) => p.clone().sub(a).setY(0);
    const onLine = (p: Vector3) => flat(p).cross(axis).length() < 1e-5;
    if (hinges.some((h) => h.axis.clone().cross(axis).length() < 1e-6 && onLine(h.a))) continue;
    const lifted = moving.slice();
    const queue = lifted.flatMap((m, f) => (m ? [f] : []));
    while (queue.length) {
      const f = queue.pop()!;
      for (const e of joints) {
        if (e.i !== f && e.j !== f) continue;
        const g = e.i === f ? e.j : e.i;
        if (lifted[g] || e.ends.every(onLine)) continue;
        lifted[g] = true;
        queue.push(g);
      }
    }
    if (!lifted.every(Boolean)) hinges.push({ a, axis, lifted });
  }

  // The paper after the step, each face with its own corners, so the stages can share its faces.
  const own = (positions: Vec3[][], parent?: number[], layers?: number[]): FoldFrame => {
    let n = 0;
    return {
      vertices_coords: positions.flat(),
      vertices_paper: t.faces.flatMap((f) => f.paper),
      faces_vertices: positions.map((pts) => pts.map(() => n++)),
      ...(parent && { faces_parent: parent }),
      ...(layers && { faces_layer: layers }),
    };
  };
  const end = { ...to, faces_parent: undefined };
  const same = t.faces.map((_, i) => i);
  /** The step staged by standing the lifted paper up by `degrees` about its hinge first; null if that's into the table. */
  const stood = ({ a, axis, lifted }: (typeof hinges)[number], degrees: number): Transition | null => {
    const turn = new Matrix4()
      .makeTranslation(a.x, a.y, a.z)
      .multiply(new Matrix4().makeRotationAxis(axis, (degrees * Math.PI) / 180))
      .multiply(new Matrix4().makeTranslation(-a.x, -a.y, -a.z));
    const p = new Vector3();
    const positions = t.faces.map((f, i) => (lifted[i] ? f.before.map((q) => p.set(...q).applyMatrix4(turn).toArray() as Vec3) : f.before));
    if (positions.some((pts) => pts.some((q) => q[1] < -1e-6))) return null;
    const up = own(positions, to.faces_parent ?? same);
    // Standing it up is one plain turn; the rest can be staged again, `stages` more times.
    const parts = [transitionStaged(from, up, false, 0), transitionStaged(up, end, true, stages)];
    return { ...t, path: { parts, ancestors: [same, same] } };
  };
  // Worked out only when tried. The first stage tries a few heights to stand the paper up to; one within it, just upright.
  return hinges.flatMap((h) =>
    (stages ? [90, -90, 60, -60] : [90, -90]).map((degrees) => {
      let made: Transition | null | undefined;
      return () => (made === undefined ? (made = stood(h, degrees)) : made);
    }),
  );
}
