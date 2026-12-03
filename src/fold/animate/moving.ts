import { Quaternion, Vector3 } from 'three';
import { box, crossDepth, overlapping } from '../cross3d';
import { facePositions, LAYER_GAP } from '../frames';
import { overlapArea } from '../geometry2d';
import { normal } from '../geometry3d';
import type { FoldFrame, Vec2, Vec3 } from '../types';
import { cutsOf, hingesFor, pieces } from './hinges';
import { hingedPose, inLandingOrder, inStep, LANDS, vertexFold } from './in-step';
import { apart, cornerGroups, deepest, grazeLetBy, JOIN_CHECKS, JOIN_FROM, joinUp, opened, spreads, TEAR, TEAR_SAMPLES } from './joined';
import { STAGE_SAMPLES, WAY_SAMPLES } from './make-way';
import { affine, easeFor, liftFor, midHeight, raised, rigid, screwsFor, sum, throughPaper } from './motion';
import { passesThrough, rawPose, together, touching } from './pose';
import { type FaceTrack, type Motion, SAME, SLACK, type Transition } from './types';

/**
 * The faces' own moves: each face screwed rigidly from where it was to where it is, or hung crease by crease from
 * paper that stays still, landing in order; and how deep each way passes paper through paper.
 */

/**
 * The paper's moves, without making way. `yielding` chooses which way round half turns go as if separate
 * pieces of paper staying put weren't there, since they can get out of the way.
 */
export function moving(from: FoldFrame, to: FoldFrame, { yielding = false } = {}): Transition {
  const fromPositions = facePositions(from);
  const toPositions = facePositions(to);
  const reps: { q: Quaternion; t: Vector3; faces: number[] }[] = [];

  const faces = to.faces_vertices.map((face, f): FaceTrack => {
    const parent = to.faces_parent?.[f] ?? f;
    const parentPaper = from.faces_vertices[parent].map((v) => from.vertices_paper[v]);
    const paper = face.map((v) => to.vertices_paper[v]);
    const toWorld = affine(parentPaper, fromPositions[parent]);
    const before = paper.map(toWorld);
    const after = toPositions[f];

    const { q, t } = rigid(paper, before, after);
    let i = reps.findIndex((r) => Math.abs(r.q.dot(q)) > 1 - SAME && r.t.distanceTo(t) < SAME);
    if (i < 0) i = reps.push({ q, t, faces: [] }) - 1;
    reps[i].faces.push(f);
    return { paper, before, after, motion: i };
  });
  cutsOf.set(faces, to.cuts ?? from.cuts ?? []);

  // Moves with the same turn (stacked layers turning over together, say, which differ only by the gap
  // between layers) go the same way round and rise as high, so they never pass through each other. Only
  // about the same crease, though: layers stacked over it move apart up and down, not across the table.
  // The same turn about a crease elsewhere (both sides folding in to the middle) goes its own way round.
  const classes: number[][] = [];
  const across = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z);
  reps.forEach((r, i) => {
    const c = classes.find((c) => Math.abs(reps[c[0]].q.dot(r.q)) > 1 - SAME && across(reps[c[0]].t, r.t) < SLACK);
    if (c) c.push(i);
    else classes.push([i]);
  });
  const motions: Motion[] = new Array(reps.length);
  const choices: { c: number[]; options: Motion[][] }[] = [];
  const put = reps.map((r) => Math.abs(r.q.w) > 1 - 1e-9 && r.t.length() < SLACK);
  // A plain fold: one stack turning, the rest staying put.
  const plain = classes.filter((c) => !c.every((i) => put[i])).length === 1;
  for (const c of classes) {
    const points = c.map((i) => reps[i].faces.flatMap((f) => faces[f].before));
    // A half turn's axis could point either way, so line each one's two ways round up with the first's.
    const options = c.map((i) => screwsFor(reps[i].q, reps[i].t));
    for (const o of options) if (o.length > 1 && o[0].axis.dot(options[0][0].axis) < 0) o.reverse();
    // A half turn can go either way round: by default over the top, lifting the paper most, for all of them;
    // but in a plain fold, under, if it ends up beneath the paper staying put (folding behind).
    let way = 0;
    if (options[0].length > 1) {
      const higher = sum(options.map((o, k) => midHeight(o[1], points[k]))) > sum(options.map((o, k) => midHeight(o[0], points[k]))) + 1e-9 ? 1 : 0;
      way = plain && endsUnder(faces, c, put) ? 1 - higher : higher;
    }
    c.forEach((i, k) => (motions[i] = options[k][way]));
    if (options[0].length > 1) choices.push({ c, options });
  }
  // But going the other way is better if it passes through less paper, as when folding a layer behind.
  if (choices.length) {
    const ignore = faces.map(() => false);
    if (yielding) for (const piece of pieces(faces)) if (piece.every((f) => put[faces[f].motion])) for (const f of piece) ignore[f] = true;
    for (const { c, options } of choices) {
      const now = throughPaper(faces, motions, c, ignore);
      if (!now) continue;
      const other = motions.slice();
      c.forEach((i, k) => (other[i] = options[k].find((m) => m !== motions[i])!));
      if (throughPaper(faces, other, c, ignore) < now) c.forEach((i) => (motions[i] = other[i]));
    }
  }
  motions.forEach((m, i) => (motions[i] = { ...m, lift: liftFor(m, reps[i].faces.flatMap((f) => faces[f].before)) }));
  // Stacks turning together ease away from their creases together too, as far as the lowest of them needs.
  for (const c of classes) {
    const points = c.flatMap((i) => reps[i].faces.flatMap((f) => faces[f].before));
    const ease = easeFor(motions[c.reduce((a, i) => (motions[i].pivot.y > motions[a].pivot.y ? i : a))], points);
    for (const i of c) motions[i] = { ...motions[i], ease };
  }
  // Paper that would dip below the table (folding something behind) lifts it, and the rest of the paper with
  // it, as you'd pick the model up: lifting only the moving part would push it up through the layers above.
  // A separate piece of paper with nothing dipping (the other half of a model made of two) stays on the table.
  const lift = Math.max(0, ...motions.map((m) => m.lift));
  const grounded = faces.map(() => false);
  if (lift) for (const piece of pieces(faces)) if (piece.every((f) => !motions[faces[f].motion].lift)) for (const f of piece) grounded[f] = true;
  let out: Transition = { faces, motions: motions.map((m) => ({ ...m, lift })), ...(grounded.some(Boolean) && { grounded }) };
  // Easing away from creases only where it helps: it can nudge a stack into paper beside the crease instead.
  if (motions.some((m) => m.ease)) {
    const plain: Transition = { faces, motions: out.motions.map((m) => ({ ...m, ease: undefined })) };
    const without = passesThrough(plain, WAY_SAMPLES);
    if (!without || without <= passesThrough(out, WAY_SAMPLES, { limit: without })) out = plain;
  }
  const found = hingesFor(faces, reps);
  const withOthers = (chosen: Transition): Transition => ({
    ...chosen,
    others: () => {
      const all = [landInOrder(out)];
      if (!found) return all;
      const deep = found.order.some((f) => found.parent[f] >= 0 && found.parent[found.parent[f]] >= 0);
      const loose = found.parent.some((p) => p === -2);
      for (const stagger of deep && !loose ? [0, 0.3, 0.5, -0.3] : [0]) all.push(landInOrder(hingedWith(out, { ...found, stagger })));
      const even = hingedWith(out, { ...found, stagger: 0 });
      for (const way of [inStep(even), vertexFold(even)]) if (way) all.push(landInOrder(way));
      return all;
    },
  });
  if (found) {
    // Folds of several creases rarely move in step: try the creases folding together, and nearest-first or
    // outermost-first when faces hang from turning paper, and keep whichever passes through least paper.
    // Faces that hang from nothing take their own motion, evenly through the step, so creases folding in turn
    // would leave them behind, coming apart from the paper they're joined to.
    const deep = found.order.some((f) => found.parent[f] >= 0 && found.parent[found.parent[f]] >= 0);
    const loose = found.parent.some((p) => p === -2);
    let hinged: Transition | null = null;
    let fewest = Infinity;
    for (const stagger of deep && !loose ? [0, 0.3, 0.5, -0.3] : [0]) {
      const tried = hingedWith(out, { ...found, stagger });
      const count = passesThrough(tried, WAY_SAMPLES);
      if (count < fewest) [hinged, fewest] = [tried, count];
      if (!count) break;
    }
    // Where creases folding each at their own rate pull the paper apart (round a swivel's point, say), they fold
    // in step instead, if that keeps it joined.
    if (tornBy(hinged!) > TEAR) {
      let closed = inStep(hinged!);
      // A squash about one point is worked out as rigid paper folds it, where that's all there is, or cuts less
      // deep than the creases in step: starting flat, where the paper's two ways of folding meet, in step can take
      // the other (the boat's small diamond does, a third of a tenth of the sheet through itself).
      const vertex = vertexFold(hinged!);
      if (closed && vertex && deepestCut(vertex) < deepestCut(closed)) closed = null;
      if (closed) [hinged, fewest] = [closed, passesThrough(closed, WAY_SAMPLES)];
      else {
        // It keeps the paper joined: kept over each piece making its own way if that pulls the paper apart,
        // whatever the paper passing through says (paper torn apart passes through less of itself).
        if (vertex && tornBy(out) > TEAR) return withOthers(landInOrder(vertex));
        if (vertex) [hinged, fewest] = [vertex, passesThrough(vertex, WAY_SAMPLES)];
      }
    }
    // Each way of moving has cases the other handles better: keep whichever passes through less paper. When
    // neither passes through any, as a collapse's faces all meeting at a point count as touching, judge a
    // compound fold by how deep any faces cut through each other, joined or not. A plain fold stays as one
    // turn: hinged, each layer of a stack turns about its own crease, and halfway they stand in one plane.
    const through = passesThrough(out, WAY_SAMPLES);
    // Unless hanging the faces from each other tears the paper where each turning its own way doesn't (a wing
    // swinging right over as the body stands up, both about one line); and the other way round, when neither
    // passes through more paper.
    const groups = cornerGroups(faces);
    const torn = (way: Transition) => Math.max(...TEAR_SAMPLES.map((s) => apart(rawPose(way, s), groups)));
    const [tornHinged, tornOwn] = [torn(hinged!), torn(out)];
    const tears = (a: number, b: number) => a > TEAR && b < a - TEAR;
    const tie = fewest === through && (tears(tornOwn, tornHinged) || (!plain && deepestCut(hinged!) <= deepestCut(out)));
    if (!tears(tornHinged, tornOwn) && (fewest < through || tie)) return withOthers(landInOrder(hinged!));
  }
  return withOthers(landInOrder(out));
}

/**
 * Whether the faces moving by the motions `group` end up mostly beneath the paper staying put that they land
 * on. Judged by where they finish, since faces joined at a crease can't be told apart by passing through.
 */
function endsUnder(faces: FaceTrack[], group: number[], put: boolean[]): boolean {
  const flat = (pts: Vec3[]): Vec2[] => pts.map((p) => [p[0], p[2]]);
  const height = (pts: Vec3[]) => pts.reduce((a, p) => a + p[1], 0) / pts.length;
  const inGroup = new Set(group);
  let under = 0;
  let over = 0;
  for (const f of faces) {
    if (!inGroup.has(f.motion)) continue;
    for (const g of faces) {
      if (!put[g.motion]) continue;
      const area = overlapArea(flat(f.after), flat(g.after));
      if (area < 1e-6) continue;
      if (height(f.after) < height(g.after)) under += area;
      else over += area;
    }
  }
  return under > over;
}

/**
 * A transition landing bottom layer first instead, if that passes through less paper as it settles, without
 * tearing it: layers joined along a crease (a neck's two halves, at its spine) can't land one after the other.
 */
function landInOrder(t: Transition): Transition {
  // Only for paper settling flat: a step ending in 3D (petals opened out, say) has nothing to land.
  if (t.faces.some((f) => Math.abs(normal(f.after)[1]) < 0.999)) return t;
  // Judged by how deep paper goes through, as landing in order trades crossings in time for others.
  let best = t;
  let now = depthThrough(t);
  let torn: number | null = null;
  let opens: number | null = null;
  for (const spread of LANDS) {
    if (!now) break;
    const ordered = inLandingOrder(t, spread);
    const d = depthThrough(ordered, now);
    if (d >= now) continue;
    torn ??= tornBy(t);
    if (tornBy(ordered) > Math.max(torn, TEAR / 2)) continue;
    // Nor where it opens the paper further than landing all together does, and further than paper is pulled
    // together from, unless it can be joined up again where it's furthest apart: a frog's leg landing a layer at
    // a time came apart by 0.019, as joining it up would have passed it through the other front quarter.
    opens ??= openedBy(t).most;
    const open = openedBy(ordered);
    if (open.most > Math.max(opens, JOIN_FROM) && !joinsUpAt(ordered, open.at)) continue;
    [best, now] = [ordered, d];
  }
  return best;
}

/**
 * How much further apart the same point of paper comes as a transition plays than at either end, at most, before
 * it's joined up, and where.
 */
function openedBy(t: Transition): { most: number; at: number } {
  const groups = cornerGroups(t.faces);
  if (!groups.length) return { most: 0, at: 0 };
  const ends: [number[], number[]] = [spreads(rawPose(t, 0), groups), spreads(rawPose(t, 1), groups)];
  let out = { most: 0, at: 0 };
  for (const s of JOIN_CHECKS) {
    const most = opened(t, groups, ends, s);
    if (most > out.most) out = { most, at: s };
  }
  return out;
}

/**
 * Whether paper come apart `s` of the way through a transition can be joined up there, as `joinFixes` would:
 * back to no further apart than it's pulled together from, grazing no deeper than it lets by.
 */
function joinsUpAt(t: Transition, s: number): boolean {
  const groups = cornerGroups(t.faces);
  const ends: [number[], number[]] = [spreads(rawPose(t, 0), groups), spreads(rawPose(t, 1), groups)];
  const raw = rawPose(t, s);
  const joined = joinUp(t.faces, raw.map((face) => face.map((p) => [...p] as Vec3)), groups, raw);
  const left = (pose: Vec3[][]) => Math.max(0, ...spreads(pose, groups).map((d, g) => d - Math.max(ends[0][g], ends[1][g])));
  return left(joined) <= JOIN_FROM && deepest(t, joined) <= grazeLetBy(t, raw, groups, left(raw));
}

/** How far apart the same point of paper comes, at most, as a transition plays (before it's pulled together). */
export function tornBy(t: Transition): number {
  const groups = cornerGroups(t.faces);
  return groups.length ? Math.max(...TEAR_SAMPLES.map((s) => apart(rawPose(t, s), groups))) : 0;
}

/** The deepest any two faces moving apart cut through each other, at a few points: faces joined at a corner too. */
function deepestCut(t: Transition): number {
  let deepest = 0;
  for (const s of WAY_SAMPLES) {
    const pose = rawPose(t, s);
    const boxes = pose.map(box);
    for (let a = 0; a < pose.length; a++) {
      for (let b = a + 1; b < pose.length; b++) {
        if (together(t, a, b) || !overlapping(boxes[a], boxes[b])) continue;
        deepest = Math.max(deepest, crossDepth(pose[a], pose[b]));
      }
    }
  }
  return deepest;
}

/** The deepest paper passes through paper, closely (as `depthThrough` adds up). */
export function deepestThrough(t: Transition): number {
  let deepest = 0;
  for (const s of STAGE_SAMPLES) {
    const pose = rawPose(t, s);
    const boxes = pose.map(box);
    for (let a = 0; a < pose.length; a++) {
      for (let b = a + 1; b < pose.length; b++) {
        if (together(t, a, b) || !overlapping(boxes[a], boxes[b])) continue;
        if (touching(t.faces, a, b)) continue;
        deepest = Math.max(deepest, crossDepth(pose[a], pose[b]));
      }
    }
  }
  return deepest;
}

/** How much paper passes through paper, closely: the depth of each crossing past stacking, added up. */
export function depthThrough(t: Transition, limit = Infinity): number {
  let total = 0;
  for (const s of STAGE_SAMPLES) {
    if (total > limit) break;
    const pose = rawPose(t, s);
    const boxes = pose.map(box);
    for (let a = 0; a < pose.length; a++) {
      for (let b = a + 1; b < pose.length; b++) {
        if (together(t, a, b) || !overlapping(boxes[a], boxes[b])) continue;
        if (touching(t.faces, a, b)) continue;
        total += Math.max(0, crossDepth(pose[a], pose[b]) - 2.5 * LAYER_GAP);
      }
    }
  }
  return total;
}

/**
 * Hinged motion for a transition, with how far its paper rises and how its layers settle into place.
 *
 * A layer folding right over from still paper can turn about the height halfway between where it starts and
 * where it lands, so the turn alone takes it to its place in the new stack: the layers of a stack swap order
 * by turning, as paper does, keeping their gaps, instead of meeting edge-on halfway (where they flicker through
 * each other) to be put right on the way. That's used unless it passes more paper through paper (a reverse
 * fold's layers turn in opposite ways, each into the other's place).
 */
function hingedWith(out: Transition, hinges: NonNullable<Transition['hinges']>): Transition {
  const plain = settled(out, { ...hinges, at: [...hinges.at] });
  const over = out.faces.flatMap((_, i) => {
    const p = hinges.parent[i];
    return p >= 0 && hinges.parent[p] === -1 && Math.abs(Math.abs(hinges.angle[i]) - Math.PI) < 1e-3 && Math.abs(hinges.dir[i][1]) < 1e-6 ? [i] : [];
  });
  if (!over.length) return plain;
  const height = (pts: Vec3[]) => pts.reduce((sum, q) => sum + q[1], 0) / pts.length;
  const at = [...hinges.at];
  for (const i of over) at[i] = [at[i][0], (height(out.faces[i].before) + height(out.faces[i].after)) / 2, at[i][2]];
  const turned = settled(out, { ...hinges, at });
  return passesThrough(turned) <= passesThrough(plain) && depthThrough(turned) <= depthThrough(plain) ? turned : plain;
}

/** Hinged motion about the given hinges: how far its paper rises, and how its layers settle into place. */
export function settled(out: Transition, hinges: NonNullable<Transition['hinges']>): Transition {
  const hinged: Transition = { ...out, hinges };
  // Turning about its crease at the height it started from, a layer lands a little off its place in the new
  // stack (by up to the stack's thickness): it makes that up on the way, rather than jumping at the end.
  const end = hingedPose({ ...hinged, hinges: { ...hinges, fix: undefined, lift: 0 } }, 1);
  hinges.fix = out.faces.map((f, i) => f.after.map((a, c): Vec3 => [a[0] - end[i][c][0], a[1] - end[i][c][1], a[2] - end[i][c][2]]));
  // Hinged paper takes its own path, so it needs its own lift to keep it off the table.
  // The lift rises and falls through the step, so a dip early on needs more of it than one halfway.
  hinges.lift = 0;
  let need = 0;
  for (let i = 1; i < 32; i++) {
    const lowest = Math.min(0, ...rawPose(hinged, i / 32).flat().map((p) => p[1]));
    if (lowest < -1e-4) need = Math.max(need, (-lowest + 0.02) / raised(i / 32));
  }
  hinges.lift = need;
  return hinged;
}
