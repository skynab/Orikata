import { Matrix4, Vector3 } from 'three';
import { LAYER_GAP } from '../frames';
import { cross, dot, normalize, scale, sub } from '../geometry3d';
import type { Vec3 } from '../types';
import { sharedEdges } from './hinges';
import { cornerGroups, TEAR } from './joined';
import { smooth } from './make-way';
import { affine, move, raised, stagger } from './motion';
import { settled, tornBy } from './moving';
import type { Transition } from './types';

/**
 * Folds that move together: creases kept folding in step so the paper between them doesn't pull apart, a single-
 * vertex fold solved directly, the small linear solver they share, and faces landing in order.
 */

/** How far through its own move face `i` is, `s` of the way through the step (see `Transition.landing`). */
export const landed = (t: Transition, i: number, s: number) => (t.landing ? Math.min(1, s / t.landing[i]) : s);

/**
 * How much more of the step the top layer may take to land than the bottom one, when landing in order. Up to
 * most of the step: tucked in between its flap's halves, the seal's tail grazes no deeper than a few layers
 * landing over 0.6 of it (0.0048, against 0.0050 over 0.4), for a few per cent more time working out the steps.
 */
export const LANDS = [0.2, 0.4, 0.6, 0.8];

/** The same moves, landing bottom layer first: each face finishes earlier the lower it ends up, by up to `spread`. */
export function inLandingOrder(t: Transition, spread: number): Transition {
  const heights = t.faces.map((f) => f.after.reduce((s, p) => s + p[1], 0) / f.after.length);
  const order = heights.map((_, i) => i).sort((a, b) => heights[a] - heights[b]);
  const landing = new Array<number>(t.faces.length);
  order.forEach((f, rank) => (landing[f] = 1 - spread * (1 - rank / Math.max(1, order.length - 1))));
  return { ...t, landing };
}

/** How much of its landing correction a hinged layer has made `s` of the way through: all of it by halfway. */
const FIX = (s: number) => smooth(Math.min(1, 2 * s));

/** Points through a step at which creases folding in step are worked out (see `inStep`), in between which they're blended. */
const STEP_SAMPLES = 40;
/** The most creases worked out in step: each point through the step solves a system that size. */
const MOST_IN_STEP = 120;
/** How much turning a crease off its steady rate counts against keeping the paper joined (radians against sheet widths). */
const OFF_STEADY = 1e-5;
/** How many times over the angles are put right at each point through the step, at most. */
const IN_STEP_ROUNDS = 12;
/** How far apart the same point of paper may be, folding in step, against where the step's ends put it. */
const IN_STEP_SLACK = 0.003;

/**
 * Hinged motion with the creases folding in step, as rigid paper must where several meet at a point: turned each
 * at its own steady rate, a ring of creases round the point (a swivel's) comes apart mid-way. At each point through
 * the step every crease's angle is worked out from the last point's, as near its steady rate as keeps the paper
 * joined (damped Gauss–Newton). Null if there's nothing to work out, or no way through that keeps it joined.
 */
export function inStep(t: Transition): Transition | null {
  const h = t.hinges!;
  const n = t.faces.length;
  const turning = h.order.filter((f) => h.parent[f] >= 0 && Math.abs(h.angle[f]) > 1e-6);
  if (!turning.length || turning.length > MOST_IN_STEP) return null;
  const m = turning.length;
  const slot = new Map(turning.map((f, k) => [f, k]));
  // The creases each face's place depends on: its own and those of the faces it hangs from.
  const chain: number[][] = new Array(n).fill(null).map(() => []);
  for (const f of h.order) if (h.parent[f] >= 0) chain[f] = slot.has(f) ? [...chain[h.parent[f]], slot.get(f)!] : chain[h.parent[f]];
  const groups = cornerGroups(t.faces);
  if (!groups.length) return null;
  const end = turning.map((f) => h.angle[f]);

  // Where every face is with the creases at `angles`, `s` of the way through, and each crease's axis and a point on it.
  const placed: Matrix4[] = new Array(n);
  const axes: Vector3[] = turning.map(() => new Vector3());
  const pivots: Vector3[] = turning.map(() => new Vector3());
  const corners: Vec3[][] = t.faces.map((f) => f.before.map(() => [0, 0, 0] as Vec3));
  const p = new Vector3();
  const pose = (angles: number[], s: number) => {
    for (const f of h.order) {
      if (h.parent[f] === -1) {
        placed[f] = new Matrix4().makeTranslation(h.shift[f][0] * s, h.shift[f][1] * s, h.shift[f][2] * s);
        continue;
      }
      const up = placed[h.parent[f]];
      const k = slot.get(f);
      const [ax, ay, az] = h.at[f];
      if (k !== undefined) {
        axes[k].set(...h.dir[f]).transformDirection(up);
        pivots[k].set(ax, ay, az).applyMatrix4(up);
      }
      const turn = new Matrix4()
        .makeTranslation(ax, ay, az)
        .multiply(new Matrix4().makeRotationAxis(new Vector3(...h.dir[f]), k === undefined ? h.angle[f] * s : angles[k]))
        .multiply(new Matrix4().makeTranslation(-ax, -ay, -az));
      placed[f] = up.clone().multiply(turn);
    }
    t.faces.forEach((face, i) =>
      face.before.forEach((q, c) => {
        if (h.parent[i] === -2) corners[i][c] = move(t.motions[face.motion], q, s);
        else corners[i][c] = p.set(...q).applyMatrix4(placed[i]).toArray() as Vec3;
      }),
    );
  };
  // How far each point of paper is from the first corner of its group, against where the ends of the step put it.
  const offsets = () => groups.flatMap((g) => g.slice(1).flatMap(([f, c]) => [0, 1, 2].map((x) => corners[f][c][x] - corners[g[0][0]][g[0][1]][x])));
  pose(end.map(() => 0), 0);
  const first = offsets();
  pose(end, 1);
  const last = offsets();

  // Layers stacked at a fold start and end a few gaps apart, and on the way each swings round its crease that far
  // out, which the ends' offsets (blended) don't follow. So a point may be as far off as its layers are apart at
  // the step's ends, at no cost: held to the blend exactly, a deep stack turning over (the boat's twelve layers)
  // was held back, then hurried through, and counted as coming apart.
  const gap = (o: number[], i: number) => Math.hypot(o[3 * i], o[3 * i + 1], o[3 * i + 2]);
  const loose = Array.from({ length: first.length / 3 }, (_, i) => gap(first, i) + gap(last, i));
  const residual = (s: number) => {
    const res = offsets().map((o, r) => o - ((1 - s) * first[r] + s * last[r]));
    for (let i = 0; i < loose.length; i++) {
      const off = gap(res, i);
      const k = off > loose[i] ? (off - loose[i]) / off : 0;
      for (let x = 0; x < 3; x++) res[3 * i + x] *= k;
    }
    return res;
  };
  // The normal equations' matrix JᵀJ and JᵀR. Each point of paper moves only with the creases it hangs from, so
  // each row of J has a few entries: added up row by row, not as a whole matrix.
  const d = new Vector3();
  const normal = (res: number[]) => {
    const JJ = Array.from({ length: m }, () => new Float64Array(m));
    const JR = new Float64Array(m);
    const row = new Map<number, [number, number, number]>();
    let r = 0;
    for (const g of groups) {
      const [f0, c0] = g[0];
      for (const [f, c] of g.slice(1)) {
        // A point within its slack pulls on nothing.
        if (!res[r] && !res[r + 1] && !res[r + 2]) {
          r += 3;
          continue;
        }
        row.clear();
        for (const [face, corner, sign] of [[f, c, 1], [f0, c0, -1]] as const) {
          for (const k of chain[face]) {
            d.set(...corners[face][corner]).sub(pivots[k]);
            d.crossVectors(axes[k], d);
            const e = row.get(k) ?? [0, 0, 0];
            row.set(k, [e[0] + sign * d.x, e[1] + sign * d.y, e[2] + sign * d.z]);
          }
        }
        for (const [a, ea] of row) {
          JR[a] += ea[0] * res[r] + ea[1] * res[r + 1] + ea[2] * res[r + 2];
          for (const [b, eb] of row) JJ[a][b] += ea[0] * eb[0] + ea[1] * eb[1] + ea[2] * eb[2];
        }
        r += 3;
      }
    }
    return { JJ, JR };
  };
  const cost = (res: number[], angles: number[], steady: number[]) =>
    res.reduce((a, x) => a + x * x, 0) + OFF_STEADY * angles.reduce((a, x, k) => a + (x - steady[k]) ** 2, 0);

  const turns: number[][] = [h.angle.map(() => 0)];
  let angles = end.map(() => 0);
  let earlier = angles;
  for (let i = 1; i < STEP_SAMPLES; i++) {
    const s = i / STEP_SAMPLES;
    const steady = end.map((a) => a * s);
    // Carried on from the last two points' angles (from the start, by a step's share of the turn).
    const guess = angles.map((a, k) => (i > 1 ? 2 * a - earlier[k] : a + end[k] / STEP_SAMPLES));
    [earlier, angles] = [angles, guess];
    let damping = 1e-6;
    pose(angles, s);
    let res = residual(s);
    let now = cost(res, angles, steady);
    for (let round = 0; round < IN_STEP_ROUNDS; round++) {
      const { JJ, JR } = normal(res);
      const A = JJ.map((jj, a) => {
        const row = new Float64Array(m + 1);
        row.set(jj);
        row[a] += OFF_STEADY;
        row[m] = -(JR[a] + OFF_STEADY * (angles[a] - steady[a]));
        return row;
      });
      let better = false;
      for (let tries = 0; tries < 6 && !better; tries++) {
        const step = solve(A.map((row, a) => row.map((x, b) => (b === a ? x + damping : x))));
        if (!step) break;
        const tried = angles.map((x, k) => x + step[k]);
        pose(tried, s);
        const r2 = residual(s);
        const c2 = cost(r2, tried, steady);
        if (c2 < now) {
          better = true;
          const moved = Math.max(...step.map(Math.abs));
          [angles, res, now] = [tried, r2, c2];
          damping = Math.max(1e-9, damping / 3);
          if (moved < 1e-7) round = Infinity;
        } else damping *= 10;
      }
      if (!better) break;
    }
    // Paper that can't be kept joined here can't be on the way through either.
    if (res.some((x) => Math.abs(x) > IN_STEP_SLACK)) return null;
    const all = h.angle.map((a) => a * s);
    turning.forEach((f, k) => (all[f] = angles[k]));
    turns.push(all);
  }
  turns.push([...h.angle]);
  // Nor if it jumps on the way (it found another way of folding the paper, not this one).
  const most = (4 * Math.max(...end.map(Math.abs))) / STEP_SAMPLES;
  for (let i = 1; i <= STEP_SAMPLES; i++) if (turning.some((f) => Math.abs(turns[i][f] - turns[i - 1][f]) > most)) return null;
  return settled({ ...t, hinges: undefined }, { ...h, stagger: 0, turns, fix: undefined, lift: 0 });
}

/**
 * A squash whose paper moves as four panels about one point, as a hat squashed into a diamond: one panel stays put,
 * two turn over about its creases, and the fourth, hinged to both, turns flat round the point. Rigid paper folds it
 * with one freedom, but it starts and ends flat, where its two ways of folding meet, and `inStep`, starting from
 * every crease at its steady rate, can take the other way (the boat's small diamond did, its creases ending far from
 * their places). Worked out here instead, as a spherical four-bar: the first panel turns steadily about its crease
 * with the still paper, and the second turns about its own as far as keeps the fourth panel's two creases at the
 * angle they make on the paper. Null unless the paper moves that way and stays joined.
 */
export function vertexFold(t: Transition): Transition | null {
  const h = t.hinges!;
  // Panels: faces moving alike, give or take the few gaps a layer shifts by as the stack is renumbered.
  const marks: Vec3[] = [[0, 0, 0], [1, 0, 0], [0, 0, 1]];
  const ends = t.faces.map((f) => marks.map((q) => move(t.motions[f.motion], q, 1)));
  const alike = (a: Vec3[], b: Vec3[]) => a.every((p, k) => Math.hypot(p[0] - b[k][0], p[1] - b[k][1], p[2] - b[k][2]) < 40 * LAYER_GAP);
  // Each face's panel: the first face moving like it.
  const firsts: number[] = [];
  const group = ends.map((e, i) => {
    const like = firsts.find((j) => alike(ends[j], e));
    if (like !== undefined) return like;
    firsts.push(i);
    return i;
  });
  const kinds = [...new Set(group)];
  const stillGroups = new Set(t.faces.flatMap((_, i) => (h.parent[i] === -1 ? [group[i]] : [])));
  if (kinds.length !== 4 || stillGroups.size !== 1 || h.parent.some((p) => p === -2)) return null;
  const g1 = [...stillGroups][0];
  type V = [number, number, number];
  const flatten = (a: V): V => normalize([a[0], 0, a[2]]);
  // Rodrigues: v turned by `angle` about the unit axis k.
  const turned = (v: V, k: V, angle: number): V => {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    return [0, 1, 2].map((n) => v[n] * c + cross(k, v)[n] * s + k[n] * dot(k, v) * (1 - c)) as V;
  };

  // The creases between panels: from the hinges where a face hangs from another panel's face, and the one that closes
  // the loop, from where faces of the two panels left meet.
  const creases = new Map<string, { a: number; b: number; at: V; dir: V; angle?: number }>();
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const f of h.order) {
    const p = h.parent[f];
    if (p < 0 || group[p] === group[f] || creases.has(key(group[p], group[f]))) continue;
    creases.set(key(group[p], group[f]), { a: group[p], b: group[f], at: h.at[f], dir: h.dir[f], angle: h.angle[f] });
  }
  for (const { i, j, shared } of sharedEdges(t.faces)) {
    const [a, b] = [group[i], group[j]];
    if (a === b || creases.has(key(a, b))) continue;
    const [p, q] = shared.map(affine(t.faces[i].paper, t.faces[i].before)) as [V, V];
    creases.set(key(a, b), { a, b, at: p, dir: normalize(sub(q, p)) });
  }
  if (creases.size !== 4) return null;
  // The panels in turn round the point: the still one, the two hanging from it, and the one hinged to those two.
  const fromStill = [...creases.values()].filter((c) => c.a === g1 || c.b === g1);
  if (fromStill.length !== 2 || fromStill.some((c) => c.angle === undefined || c.a !== g1)) return null;
  const [c12, c13] = fromStill;
  const [g2, g3] = [c12.b, c13.b];
  const g4 = kinds.find((g) => g !== g1 && g !== g2 && g !== g3)!;
  const c24 = creases.get(key(g2, g4));
  const c34 = creases.get(key(g3, g4));
  if (!c24 || !c34) return null;
  // The point they turn about: where the two creases from the still panel cross, on the table.
  const [p, d, q, e] = [c12.at, flatten(c12.dir), c13.at, flatten(c13.dir)];
  const det = d[0] * e[2] - d[2] * e[0];
  if (Math.abs(det) < 1e-6) return null;
  const k1 = ((q[0] - p[0]) * e[2] - (q[2] - p[2]) * e[0]) / det;
  const apex: V = [p[0] + d[0] * k1, 0, p[2] + d[2] * k1];
  // Every crease must pass through it (on the table), and each runs out from it towards where its faces meet.
  const ray = (c: { at: V; dir: V }): V | null => {
    const off: V = [c.at[0] - apex[0], 0, c.at[2] - apex[2]];
    const r = flatten(c.dir);
    if (Math.hypot(...cross(off, r)) > 0.01) return null;
    return dot(off, r) >= 0 ? r : scale(r, -1);
  };
  const rays = [c12, c13, c24, c34].map(ray);
  if (rays.some((r) => !r)) return null;
  const [, r13, r24, r34] = rays as V[];
  const cos4 = dot(r24, r34);
  const cos3 = dot(r13, r34);
  // Each panel's turn about the point, as a rotation (a function on directions), at s of the way.
  const rotations = (s: number, side: number, way: number): ((v: V) => V)[] | null => {
    const a2 = way * Math.abs(c12.angle as number) * s;
    const k12 = c12.dir;
    const c = turned(r24, k12, a2);
    // r34 carried by panel 3, about c13's crease: on the circle round r13, as far from c as it is from r24.
    const cosUV = dot(r13, c);
    const den = 1 - cosUV * cosUV;
    if (den < 1e-12) return null;
    const x = (cos3 - cos4 * cosUV) / den;
    const y = (cos4 - cos3 * cosUV) / den;
    const inPlane = [0, 1, 2].map((n) => x * r13[n] + y * c[n]) as V;
    const rest = 1 - dot(inPlane, inPlane);
    if (rest < -1e-9) return null;
    const out = normalize(cross(r13, c));
    const dd = [0, 1, 2].map((n) => inPlane[n] + side * Math.sqrt(Math.max(0, rest)) * out[n]) as V;
    // Panel 3's turn about its crease taking r34 to dd.
    const k13 = c13.dir;
    const perp = (v: V) => normalize(sub(v, scale(k13, dot(v, k13))));
    const [u0, u1] = [perp(r34), perp(dd)];
    const a3 = Math.atan2(dot(k13, cross(u0, u1)), dot(u0, u1));
    // Panel 4: the rotation taking (r24, r34) to (c, dd).
    const frame = (a: V, b: V): V[] => {
      const n = normalize(cross(a, b));
      return [a, normalize(cross(n, a)), n];
    };
    const [from, to] = [frame(r24, r34), frame(c, dd)];
    const r4 = (v: V): V => {
      const w = from.map((f) => dot(f, v));
      return [0, 1, 2].map((n) => to[0][n] * w[0] + to[1][n] * w[1] + to[2][n] * w[2]) as V;
    };
    return [(v) => v, (v) => turned(v, k12, a2), (v) => turned(v, k13, a3), r4];
  };
  const panelOf = new Map([[g1, 0], [g2, 1], [g3, 2], [g4, 3]]);
  // A hinge's angle at s: the turn of the face's panel relative to its parent's, about the hinge's own crease.
  const hingeAngle = (rot: ((v: V) => V)[], f: number) => {
    const [pp, pf] = [panelOf.get(group[h.parent[f]])!, panelOf.get(group[f])!];
    if (pp === pf) return 0;
    const k = h.dir[f] as V;
    const w = normalize(cross(k, Math.abs(k[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    // Relative turn: undo the parent's turn on the child's turned vector. Rotations about the point keep angles,
    // so the parent's inverse is found by turning back the frame it carries.
    const [ax, ay, az] = [rot[pp]([1, 0, 0]), rot[pp]([0, 1, 0]), rot[pp]([0, 0, 1])];
    const back = (v: V): V => [dot(ax, v), dot(ay, v), dot(az, v)];
    const w1 = back(rot[pf](w));
    return Math.atan2(dot(k, cross(w, w1)), dot(w, w1));
  };
  // Which way the first panel turns (a half turn goes either way round), and which way the second leaves the table.
  for (const [way, side] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const turns: number[][] = [h.angle.map(() => 0)];
    let ok = true;
    // Up to the end, which is folded flat, where the panels' creases line up and the four-bar has no one answer:
    // it ends where the step does.
    for (let i = 1; i < STEP_SAMPLES && ok; i++) {
      const s = i / STEP_SAMPLES;
      const rot = rotations(s, side, way);
      if (!rot) {
        ok = false;
        break;
      }
      const all = h.angle.map((a, f) => (h.parent[f] < 0 ? a * s : 0));
      for (const f of h.order) if (h.parent[f] >= 0) all[f] = hingeAngle(rot, f);
      // Carried on from the last point, round past a half turn rather than jumping back.
      const prev = turns[i - 1];
      for (const f of h.order) if (h.parent[f] >= 0) all[f] += 2 * Math.PI * Math.round((prev[f] - all[f]) / (2 * Math.PI));
      turns.push(all);
    }
    if (!ok) continue;
    // Every crease at its angle, or a whole turn off it (the same place), whichever is nearer the way it came.
    const before = turns[STEP_SAMPLES - 1];
    turns.push(h.angle.map((a, f) => (h.parent[f] >= 0 ? a + 2 * Math.PI * Math.round((before[f] - a) / (2 * Math.PI)) : a)));
    const most = (4 * Math.PI) / STEP_SAMPLES;
    if (h.order.some((f) => turns.some((a, i) => i > 0 && Math.abs(a[f] - turns[i - 1][f]) > most))) continue;
    const folded = settled({ ...t, hinges: undefined }, { ...h, stagger: 0, turns, fix: undefined, lift: 0 });
    if (tornBy(folded) <= TEAR) return folded;
  }
  return null;
}

/** Solves a square system given as rows with the right-hand side last (Gaussian elimination); null if singular. */
function solve(rows: Float64Array[]): number[] | null {
  const n = rows.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(rows[r][c]) > Math.abs(rows[best][c])) best = r;
    if (Math.abs(rows[best][c]) < 1e-14) return null;
    [rows[c], rows[best]] = [rows[best], rows[c]];
    for (let r = c + 1; r < n; r++) {
      const k = rows[r][c] / rows[c][c];
      if (!k) continue;
      for (let x = c; x <= n; x++) rows[r][x] -= k * rows[c][x];
    }
  }
  const out = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = rows[r][n];
    for (let x = r + 1; x < n; x++) sum -= rows[r][x] * out[x];
    out[r] = sum / rows[r][r];
  }
  return out;
}

/** A hinged face's turn `s` of the way through its own move, from the angles worked out in step. */
function turnAt(turns: number[][], f: number, s: number): number {
  const x = Math.min(1, Math.max(0, s)) * STEP_SAMPLES;
  const i = Math.min(STEP_SAMPLES - 1, Math.floor(x));
  return turns[i][f] + (turns[i + 1][f] - turns[i][f]) * (x - i);
}

/** Faces placed by hinges, each turning about its crease by its share of the way, carried by its parent. */

export function hingedPose(t: Transition, s: number): Vec3[][] {
  const h = t.hinges!;
  const placed: Matrix4[] = new Array(t.faces.length);
  const depth: number[] = new Array(t.faces.length).fill(0);
  for (const f of h.order) if (h.parent[f] >= 0) depth[f] = depth[h.parent[f]] + 1;
  const deepest = Math.max(1, ...depth);
  for (const f of h.order) {
    if (h.parent[f] === -1) {
      placed[f] = new Matrix4().makeTranslation(h.shift[f][0] * s, h.shift[f][1] * s, h.shift[f][2] * s);
      continue;
    }
    const [ax, ay, az] = h.at[f];
    const turn = new Matrix4()
      .makeTranslation(ax, ay, az)
      .multiply(
        new Matrix4().makeRotationAxis(
          new Vector3(...h.dir[f]),
          h.turns ? turnAt(h.turns, f, landed(t, f, s)) : h.angle[f] * stagger(h.stagger ?? 0, depth[f], deepest, landed(t, f, s)),
        ),
      )
      .multiply(new Matrix4().makeTranslation(-ax, -ay, -az));
    placed[f] = placed[h.parent[f]].clone().multiply(turn);
  }
  const p = new Vector3();
  const lifted = h.lift * raised(s);
  return t.faces.map((f, i) => {
    if (h.parent[i] === -2) return f.before.map((q) => move(t.motions[f.motion], q, landed(t, i, s)));
    const settle = h.fix ? FIX(landed(t, i, s)) : 0;
    const rise = t.grounded?.[i] ? 0 : lifted;
    return f.before.map((q, c) => {
      p.set(...q).applyMatrix4(placed[i]);
      const d = h.fix?.[i][c];
      return d ? [p.x + d[0] * settle, p.y + rise + d[1] * settle, p.z + d[2] * settle] : [p.x, p.y + rise, p.z];
    });
  });
}
