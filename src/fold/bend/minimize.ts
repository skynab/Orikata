import type { Vec3 } from '../types';
import type { Hinge, Tri } from './mesh';
import { cross, dot, length, sub } from '../geometry3d';
import { edgeContactNow, type EdgePair } from './edges';
import { barrier, type SweptContacts } from './swept';

/**
 * A stage of bending paper as one energy brought to its least (see docs/bending-plan.md, "Improving the solver"):
 * the paper's edges keeping their lengths, its hinges bending as little as they can, its guides and goals pulling
 * it where it's to go, and it keeping clear of other layers and the table, all at once. Solving the constraints one
 * at a time instead, with lengths set at the end on their own, leaves the paper wherever the last of them put it;
 * this finds the balance between them.
 *
 * Newton's method, each step solved by conjugate gradients with each point's own 3 × 3 block as preconditioner, and
 * a line search so every step lowers the energy. The edges' lengths are exact, by an augmented Lagrangian: each
 * edge a stiff spring whose rest is moved, round by round, by how far it was off (its multiplier), until it isn't.
 * So the springs needn't be so stiff that the steps can't be solved.
 */

/** What the energy is made of, for points `p` (those with `w` 0 stay put). */
export interface Energy {
  edges: [number, number][];
  lengths: number[];
  /**
   * Edges that may get shorter but not longer: paper crumpling for a while, as a balloon's ends do while it's blown
   * up (see BendProblem.crumple). Shorter, their springs are `GIVE` as stiff, so the paper draws in evenly rather
   * than a few edges collapsing; longer, as stiff as any.
   */
  give?: boolean[];
  /** Each edge's spring, per unit of its strain squared and its length (so the energy is about the area's). */
  stretch: number;
  hinges: Hinge[];
  /** Each hinge's angle to keep, and how stiffly (energy per radian squared). */
  angles: number[];
  stiffness: number[];
  /** Places on the paper (corners `ids`, weighted) pulled towards `to`, per unit of distance squared. */
  guides: { ids: number[]; weights: number[]; to: Vec3 }[];
  guide: number;
  /** Points pulled to places, stiffly. */
  goals: { vertex: number; to: Vec3 }[];
  goal: number;
  triangles: Tri[];
  /** Points to keep a gap from a triangle, on a side of it (see solver.ts): looked for again each step. */
  contacts?: () => { v: number; t: number; side: number; gap: number }[];
  contact: number;
  /** Edges to keep a gap from other edges, on a side of them (see edges.ts): looked for again each step. */
  edgeContacts?: () => EdgePair[];
  /**
   * Contacts that never let paper through (see swept.ts), in place of `contacts` and `edgeContacts` (but for points
   * through triangles as the paper starts, still kept to their sides by `contacts`): held by a barrier `stiffness`
   * strong, and each step cut short where paper would meet paper on its way.
   */
  swept?: { contacts: SweptContacts; stiffness: number };
  /** A height no point goes below, and how stiffly. */
  floor?: number;
}

/** How a minimisation went: the rounds of the edges' multipliers, Newton steps, and the strain it ended at. */
export interface Minimized {
  rounds: number;
  steps: number;
  strain: number;
}

/**
 * Layers lie a gap apart in a stack, so the least squeeze would bring thousands of contacts in at once, and each
 * coming and going breaks the steps; they're kept only this share of their gap apart, and what goes further is put
 * right at the end of the stage (solver.ts's \`settleLayers\`).
 */
const SLACK = 0.5;
/**
 * How stiffly crumpling paper resists drawing in, against stretching (see Energy.give). Softer, a few triangles fold
 * over each other and pop up as the paper opens out again; stiffer, the paper lags behind its guides (tuned on the
 * balloon: at 1e-2 it fell 1.6 cm behind and snapped a little).
 */
const GIVE = 3e-3;
/** A step lowering the energy by less than this share of it ends the round. */
const LEVEL = 1e-4;
const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));

/** A hinge's fold angle (as solver.ts's `hingeAngle`). */
function angleOf(p: Vec3[], h: Hinge): number {
  const e = sub(p[h.b], p[h.a]);
  const nA = cross(e, sub(p[h.c], p[h.a]));
  const nB = cross(sub(p[h.d], p[h.a]), e);
  return Math.atan2(dot(cross(nA, nB), e) / length(e), dot(nA, nB));
}

/** Its gradient for the hinge's four points, a, b, c, d (as solver.ts's `hingeGradient`). */
function angleGradient(p: Vec3[], h: Hinge): Vec3[] {
  const e = sub(p[h.b], p[h.a]);
  const el = length(e);
  const nA = cross(e, sub(p[h.c], p[h.a]));
  const nB = cross(sub(p[h.d], p[h.a]), e);
  const gc = nA.map((x) => (-x * el) / dot(nA, nA)) as Vec3;
  const gd = nB.map((x) => (-x * el) / dot(nB, nB)) as Vec3;
  const sc = dot(sub(p[h.c], p[h.a]), e) / (el * el);
  const sd = dot(sub(p[h.d], p[h.a]), e) / (el * el);
  const gb: Vec3 = [-(sc * gc[0] + sd * gd[0]), -(sc * gc[1] + sd * gd[1]), -(sc * gc[2] + sd * gd[2])];
  const ga: Vec3 = [-(gc[0] + gd[0] + gb[0]), -(gc[1] + gd[1] + gb[1]), -(gc[2] + gd[2] + gb[2])];
  return [ga, gb, gc, gd];
}

/** A contact as it is now: the point's distance out from the triangle (along `n`, its side), and where its foot is. */
function contactNow(p: Vec3[], tri: Tri, v: number, side: number): { d: number; n: Vec3; foot: [number, number, number] } | null {
  const [a, b, c] = tri.map((i) => p[i]);
  const m = cross(sub(b, a), sub(c, a));
  const ml = length(m);
  if (ml < 1e-15) return null;
  const n = m.map((x) => (x * side) / ml) as Vec3;
  const q = p[v];
  const d = dot(sub(q, a), n);
  // The foot's barycentric weights, from the areas it makes with each edge.
  const f = sub(q, n.map((x) => x * d) as Vec3);
  const wa = dot(cross(sub(b, f), sub(c, f)), m) / (ml * ml);
  const wb = dot(cross(sub(c, f), sub(a, f)), m) / (ml * ml);
  const wc = 1 - wa - wb;
  if (Math.min(wa, wb, wc) < -0.05) return null;
  return { d, n, foot: [wa, wb, wc] };
}

/**
 * Brings `p` to the energy's least, moving only points with `w` > 0, for at most `rounds` rounds of the edges'
 * multipliers (`multipliers`, kept by the caller from one stage to the next) of at most `steps` Newton steps each,
 * stopping once every edge is within `settled` of its length and a round barely moves the paper.
 */
export function minimize(
  p: Vec3[],
  w: number[],
  energy: Energy,
  multipliers: Float64Array,
  { rounds = 8, steps = 12, settled = 1e-4 }: { rounds?: number; steps?: number; settled?: number } = {},
): Minimized {
  const n = p.length;
  const { edges, lengths, stretch, hinges, angles, stiffness, guides, guide, goals, goal, triangles, contact, floor, give, swept } = energy;
  const spring = edges.map((_, k) => stretch * lengths[k]);
  // Points next to a triangle (on an edge with one of its corners): across a fold lying flat they're almost on it,
  // and that's the fold, not paper touching paper.
  const next = p.map(() => new Set<number>());
  for (const [a, b] of edges) {
    next[a].add(b);
    next[b].add(a);
  }
  const beside = (v: number, t: number) => triangles[t].some((c) => c === v || next[c].has(v));
  // The terms' points in plain arrays, for the Hessian's products below (up to 200 a step): made of closures and
  // little arrays, they were a quarter of the frog's legs' time (December 2026).
  const E = edges.length;
  const H = hinges.length;
  const ends = Int32Array.from(edges.flat());
  const hingePoints = Int32Array.from(hinges.flatMap((h) => [h.a, h.b, h.c, h.d]));
  const guideStart = new Int32Array(guides.length + 1);
  guides.forEach((g, k) => (guideStart[k + 1] = guideStart[k] + g.ids.length));
  const guidePoints = Int32Array.from(guides.flatMap((g) => g.ids));
  const guideWeights = Float64Array.from(guides.flatMap((g) => g.weights));
  let used = 0;
  let round = 0;
  /** An edge's strain as its spring sees it: a crumpling edge's only when it's longer than the paper. */
  const strainOf = (k: number, dl: number) => {
    const s = (dl - lengths[k]) / lengths[k];
    return give?.[k] ? Math.max(0, s) : s;
  };
  const strainNow = () => Math.max(0, ...edges.map(([a, b], k) => Math.abs(strainOf(k, length(sub(p[b], p[a]))))));
  /** An edge's term in the energy at length `dl`: its strain, offset by its multiplier, and its spring. */
  const edgeTerm = (k: number, dl: number) => {
    const s = (dl - lengths[k]) / lengths[k];
    if (give?.[k]) return { c: s, stiff: s < 0 ? GIVE * spring[k] : spring[k] };
    return { c: s + multipliers[k] / spring[k], stiff: spring[k] };
  };

  for (; round < rounds; round++) {
    let moved = 0;
    for (let step = 0; step < steps; step++) {
      used++;
      const pairs = (energy.contacts?.() ?? []).filter((pair) => !beside(pair.v, pair.t) && (!swept || swept.contacts.through(pair.v, pair.t)));
      const edgePairs = swept ? [] : (energy.edgeContacts?.() ?? []);
      const held = swept ? swept.contacts.active(p) : [];
      // Everything the step needs, at where the paper is now: each term's residual and its gradients.
      const grad = new Float64Array(3 * n);
      const diag = new Float64Array(9 * n);
      const addDiag = (v: number, g: Vec3, k: number) => {
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) diag[9 * v + 3 * i + j] += k * g[i] * g[j];
      };
      const edgeDir = edges.map(([a, b], k) => {
        const d = sub(p[b], p[a]);
        const dl = length(d) || 1e-12;
        const u = d.map((x) => x / dl) as Vec3;
        // Strain, offset by the multiplier: the spring's rest moved by how far it was off before. A crumpling edge's
        // has no multiplier, and drawn in, it's soft.
        const { c, stiff } = edgeTerm(k, dl);
        const s = stiff / lengths[k];
        for (let i = 0; i < 3; i++) {
          grad[3 * b + i] += s * c * u[i] * 1;
          grad[3 * a + i] -= s * c * u[i];
        }
        const k2 = stiff / (lengths[k] * lengths[k]);
        addDiag(a, u, k2);
        addDiag(b, u, k2);
        return { u, k2 };
      });
      const along = new Float64Array(3 * E);
      const edgeStiff = new Float64Array(E);
      edgeDir.forEach(({ u, k2 }, k) => {
        along.set(u, 3 * k);
        edgeStiff[k] = k2;
      });
      const hingeGrad = hinges.map((h, k) => {
        if (!stiffness[k]) return null;
        const g = angleGradient(p, h);
        const r = wrap(angleOf(p, h) - angles[k]);
        [h.a, h.b, h.c, h.d].forEach((v, i) => {
          for (let c = 0; c < 3; c++) grad[3 * v + c] += stiffness[k] * r * g[i][c];
          addDiag(v, g[i], stiffness[k]);
        });
        return g;
      });
      const hingeGrads = new Float64Array(12 * H);
      hingeGrad.forEach((g, k) => g?.forEach((x, i) => hingeGrads.set(x, 12 * k + 3 * i)));
      guides.forEach(({ ids, weights, to }) => {
        const at: Vec3 = [0, 0, 0];
        ids.forEach((v, i) => {
          for (let c = 0; c < 3; c++) at[c] += weights[i] * p[v][c];
        });
        ids.forEach((v, i) => {
          for (let c = 0; c < 3; c++) {
            grad[3 * v + c] += guide * weights[i] * (at[c] - to[c]);
            diag[9 * v + 4 * c] += guide * weights[i] * weights[i];
          }
        });
      });
      for (const { vertex: v, to } of goals) {
        for (let c = 0; c < 3; c++) {
          grad[3 * v + c] += goal * (p[v][c] - to[c]);
          diag[9 * v + 4 * c] += goal;
        }
      }
      const touching = pairs.flatMap((pair) => {
        const now = contactNow(p, triangles[pair.t], pair.v, pair.side);
        const keep = SLACK * pair.gap;
        if (!now || now.d >= keep) return [];
        const ids = [pair.v, ...triangles[pair.t]];
        const coef = [1, -now.foot[0], -now.foot[1], -now.foot[2]];
        const r = now.d - keep;
        ids.forEach((v, i) => {
          for (let c = 0; c < 3; c++) grad[3 * v + c] += contact * r * coef[i] * now.n[c];
          addDiag(v, now.n.map((x) => x * coef[i]) as Vec3, contact);
        });
        return [{ ids, coef, n: now.n, h: contact }];
      });
      for (const pair of edgePairs) {
        const now = edgeContactNow(p, pair);
        const keep = SLACK * pair.gap;
        if (!now || now.dist >= keep) continue;
        const r = now.dist - keep;
        now.ids.forEach((v, i) => {
          for (let c = 0; c < 3; c++) grad[3 * v + c] += contact * r * now.coef[i] * now.n[c];
          addDiag(v, now.n.map((x) => x * now.coef[i]) as Vec3, contact);
        });
        touching.push({ ids: now.ids, coef: now.coef, n: now.n, h: contact });
      }
      for (const c of held) {
        const b = barrier(c.d, c.near);
        const [g, h] = [swept!.stiffness * b.g, swept!.stiffness * b.h];
        c.ids.forEach((v, i) => {
          for (let x = 0; x < 3; x++) grad[3 * v + x] += g * c.coef[i] * c.n[x];
          addDiag(v, c.n.map((x) => x * c.coef[i]) as Vec3, h);
        });
        touching.push({ ids: c.ids, coef: c.coef, n: c.n, h });
      }
      const below = floor === undefined ? [] : p.flatMap((q, v) => (w[v] && q[1] < floor ? [v] : []));
      for (const v of below) {
        grad[3 * v + 1] += contact * (p[v][1] - floor!);
        diag[9 * v + 4] += contact;
      }
      for (let v = 0; v < n; v++) if (!w[v]) for (let c = 0; c < 3; c++) grad[3 * v + c] = 0;

      // The contacts touching now, in plain arrays too.
      const T = touching.length;
      const touchStart = new Int32Array(T + 1);
      touching.forEach((t, q) => (touchStart[q + 1] = touchStart[q] + t.ids.length));
      const touchPoints = Int32Array.from(touching.flatMap((t) => t.ids));
      const touchCoef = Float64Array.from(touching.flatMap((t) => t.coef));
      const touchNormal = Float64Array.from(touching.flatMap((t) => t.n));
      const touchStiff = Float64Array.from(touching.map((t) => t.h));
      // A little of each point's own block, so a part held by nothing (paper that can turn freely) still solves.
      const own = new Float64Array(n);
      for (let v = 0; v < n; v++) own[v] = 1e-6 * (diag[9 * v] + diag[9 * v + 4] + diag[9 * v + 8] + 1e-9);

      // The Gauss–Newton Hessian times x, without making it.
      const times = (x: Float64Array, out: Float64Array) => {
        out.fill(0);
        for (let k = 0; k < E; k++) {
          const a = ends[2 * k];
          const b = ends[2 * k + 1];
          const u0 = along[3 * k];
          const u1 = along[3 * k + 1];
          const u2 = along[3 * k + 2];
          const j = edgeStiff[k] * (u0 * (x[3 * b] - x[3 * a]) + u1 * (x[3 * b + 1] - x[3 * a + 1]) + u2 * (x[3 * b + 2] - x[3 * a + 2]));
          out[3 * b] += j * u0;
          out[3 * a] -= j * u0;
          out[3 * b + 1] += j * u1;
          out[3 * a + 1] -= j * u1;
          out[3 * b + 2] += j * u2;
          out[3 * a + 2] -= j * u2;
        }
        for (let k = 0; k < H; k++) {
          if (!hingeGrad[k]) continue;
          let j = 0;
          for (let i = 0; i < 4; i++) {
            const [v, g] = [hingePoints[4 * k + i], 12 * k + 3 * i];
            j += hingeGrads[g] * x[3 * v] + hingeGrads[g + 1] * x[3 * v + 1] + hingeGrads[g + 2] * x[3 * v + 2];
          }
          j *= stiffness[k];
          for (let i = 0; i < 4; i++) {
            const [v, g] = [hingePoints[4 * k + i], 12 * k + 3 * i];
            for (let c = 0; c < 3; c++) out[3 * v + c] += j * hingeGrads[g + c];
          }
        }
        for (let q = 0; q < guides.length; q++) {
          for (let c = 0; c < 3; c++) {
            let j = 0;
            for (let i = guideStart[q]; i < guideStart[q + 1]; i++) j += guideWeights[i] * x[3 * guidePoints[i] + c];
            for (let i = guideStart[q]; i < guideStart[q + 1]; i++) out[3 * guidePoints[i] + c] += guide * guideWeights[i] * j;
          }
        }
        for (const { vertex: v } of goals) for (let c = 0; c < 3; c++) out[3 * v + c] += goal * x[3 * v + c];
        for (let q = 0; q < T; q++) {
          const [n0, n1, n2, h] = [touchNormal[3 * q], touchNormal[3 * q + 1], touchNormal[3 * q + 2], touchStiff[q]];
          let j = 0;
          for (let i = touchStart[q]; i < touchStart[q + 1]; i++) {
            const v = touchPoints[i];
            j += touchCoef[i] * (n0 * x[3 * v] + n1 * x[3 * v + 1] + n2 * x[3 * v + 2]);
          }
          for (let i = touchStart[q]; i < touchStart[q + 1]; i++) {
            const v = touchPoints[i];
            out[3 * v] += h * touchCoef[i] * j * n0;
            out[3 * v + 1] += h * touchCoef[i] * j * n1;
            out[3 * v + 2] += h * touchCoef[i] * j * n2;
          }
        }
        for (const v of below) out[3 * v + 1] += contact * x[3 * v + 1];
        for (let v = 0; v < n; v++) {
          if (!w[v]) out[3 * v] = out[3 * v + 1] = out[3 * v + 2] = 0;
          else for (let c = 0; c < 3; c++) out[3 * v + c] += own[v] * x[3 * v + c];
        }
      };
      // Each point's block, inverted, as the preconditioner.
      const inverse = new Float64Array(9 * n);
      for (let v = 0; v < n; v++) {
        const m = Array.from(diag.subarray(9 * v, 9 * v + 9));
        const eps = 1e-6 * (m[0] + m[4] + m[8]) + 1e-12;
        m[0] += eps;
        m[4] += eps;
        m[8] += eps;
        const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
        const inv = [
          m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
          m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
          m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
        ];
        for (let i = 0; i < 9; i++) inverse[9 * v + i] = w[v] ? inv[i] / det : 0;
      }
      const precondition = (r: Float64Array, z: Float64Array) => {
        for (let v = 0; v < n; v++)
          for (let i = 0; i < 3; i++) z[3 * v + i] = inverse[9 * v + 3 * i] * r[3 * v] + inverse[9 * v + 3 * i + 1] * r[3 * v + 1] + inverse[9 * v + 3 * i + 2] * r[3 * v + 2];
      };
      // Conjugate gradients for the step: H Δ = −grad.
      const delta = new Float64Array(3 * n);
      const r = grad.map((x) => -x);
      const z = new Float64Array(3 * n);
      precondition(r, z);
      const d = Float64Array.from(z);
      const hd = new Float64Array(3 * n);
      const inner = (a: Float64Array, b: Float64Array) => {
        let sum = 0;
        for (let i = 0; i < a.length; i++) sum = sum + a[i] * b[i];
        return sum;
      };
      let rz = inner(r, z);
      // Only as closely as a step of Newton's needs (the next step corrects it).
      const stop = rz * 1e-6;
      for (let it = 0; it < 200 && rz > stop; it++) {
        times(d, hd);
        const dhd = inner(d, hd);
        if (dhd <= 0) break;
        const a = rz / dhd;
        for (let i = 0; i < 3 * n; i++) {
          delta[i] += a * d[i];
          r[i] -= a * hd[i];
        }
        precondition(r, z);
        const next = inner(r, z);
        const beta = next / rz;
        for (let i = 0; i < 3 * n; i++) d[i] = z[i] + beta * d[i];
        rz = next;
      }

      // A line search on the energy itself, so the step lowers it: whole, else halved until it does.
      const value = () => {
        let e = 0;
        edges.forEach(([a, b], k) => {
          const { c, stiff } = edgeTerm(k, length(sub(p[b], p[a])));
          e += (stiff / 2) * c * c;
        });
        hinges.forEach((h, k) => {
          if (stiffness[k]) e += (stiffness[k] / 2) * wrap(angleOf(p, h) - angles[k]) ** 2;
        });
        for (const { ids, weights, to } of guides) {
          for (let c = 0; c < 3; c++) {
            let at = -to[c];
            ids.forEach((v, i) => (at += weights[i] * p[v][c]));
            e += (guide / 2) * at * at;
          }
        }
        for (const { vertex: v, to } of goals) e += (goal / 2) * dot(sub(p[v], to), sub(p[v], to));
        for (const pair of pairs) {
          const now = contactNow(p, triangles[pair.t], pair.v, pair.side);
          if (now && now.d < SLACK * pair.gap) e += (contact / 2) * (now.d - SLACK * pair.gap) ** 2;
        }
        for (const pair of edgePairs) {
          const now = edgeContactNow(p, pair);
          if (now && now.dist < SLACK * pair.gap) e += (contact / 2) * (now.dist - SLACK * pair.gap) ** 2;
        }
        for (const c of held) e += swept!.stiffness * barrier(swept!.contacts.again(p, c).d, c.near).e;
        if (floor !== undefined) for (let v = 0; v < n; v++) if (w[v] && p[v][1] < floor) e += (contact / 2) * (p[v][1] - floor) ** 2;
        return e;
      };
      const start = p.map((q) => [...q] as Vec3);
      const before = value();
      // Never further than paper can go before meeting paper.
      let scale = swept ? swept.contacts.toi(p, delta) : 1;
      let after = Infinity;
      for (let tries = 0; tries < 12; tries++) {
        for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) p[v][c] = start[v][c] + scale * delta[3 * v + c];
        after = value();
        if (after <= before) break;
        scale /= 2;
      }
      if (after > before) {
        for (let v = 0; v < n; v++) p[v] = start[v];
        break;
      }
      let far = 0;
      for (let v = 0; v < n; v++) far = Math.max(far, scale * Math.hypot(delta[3 * v], delta[3 * v + 1], delta[3 * v + 2]));
      const settling = before - after < LEVEL * before;
      moved = Math.max(moved, far);
      // Done once a step barely lowers the energy: the rest is the edges' (the next round), or nothing.
      if (far < 1e-7 || settling) break;
    }
    // The springs' rests moved by how far each edge is off.
    edges.forEach(([a, b], k) => {
      if (!give?.[k]) multipliers[k] += spring[k] * ((length(sub(p[b], p[a])) - lengths[k]) / lengths[k]);
    });
    if (strainNow() <= settled) {
      round++;
      break;
    }
  }
  return { rounds: round, steps: used, strain: strainNow() };
}
