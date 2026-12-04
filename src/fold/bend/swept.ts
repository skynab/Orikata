import type { Vec3 } from '../types';
import type { Tri } from './mesh';

/**
 * Contacts that never let paper through paper (see BendProblem.swept), after Li et al., "Incremental potential
 * contact" (2020) and "Codimensional incremental potential contact" (2021):
 *
 * - every point near a triangle it isn't part of, and every two edges near each other, are held apart by an energy
 *   that grows without end as they come together (`barrier`), whichever side they're on: no sides are kept, so
 *   paper that goes round an edge, or changes which layer it lies under, is free to;
 * - before the paper moves, each step is cut short where any point would first meet a triangle or any edge an edge
 *   along its whole way (additive continuous collision detection, Li et al. 2021, `toi`), so nothing passes through
 *   between looks, however far a step goes.
 *
 * Paper as it starts closer than `near` (layers touching at a fold, where the mesh can't round the paper off) is left
 * alone (see `TOUCHING`), and so is paper already through other paper as it starts (see `crossed`): its points and
 * triangles are left to the contacts that keep sides (`through`).
 *
 * Not yet used by any model (December 2026): with contacts that never give, the bent frames can't follow the rigid
 * motion where it passes through paper, and jam. The heart's top stopped 0.19 to 0.26 short of where it lands, its
 * paper stretched by 4% to 9%, the swan's neck 0.48 to 0.73 short, even with the paper that stays put led ten or a
 * hundred times more weakly; the crane's neck landed (0.011 off) but went 0.0049 deep against 0.0032. With paper
 * crossed as it starts left to contacts with sides, the heart's top went 0.0045 deep (against 0.0051 for the step as
 * it's made), but stretched by 8%, over the 5% allowed. Leading the paper in the way open and closed again on a path
 * planned beforehand made it no better (docs/clipping-plan.md, Progress, "Planned paths").
 */

/** A contact as it is now: how far apart, the points it moves, by how much each, which way, and the gap it's held to. */
export interface SweptContact {
  d: number;
  ids: number[];
  coef: number[];
  n: Vec3;
  near: number;
}

/** A pair: a point and a triangle (`t`), or two edges (`e`, by index into the mesh's edges). */
type Pair = { v: number; t: number } | { e: [number, number] };

/**
 * Paper closer than the barrier's reach as it starts is touching: the same paper meeting itself at a seam in the
 * mesh, or a flap's layers lying right on each other where it's folded (the mesh can't round the fold off). Left
 * alone: held where it started, sliding paper that close cut every step short to nothing (the heart's top, which
 * then stretched by 17% against its guides, December 2026).
 */
const TOUCHING = 1;
/** How far along the way a step stops short of paper meeting paper: at a tenth of the distance it started at. */
const SHORT = 0.1;

const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
const lerp = (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];

/** Whether segment ab passes through triangle tuv (crossing its plane inside it). */
function edgeThroughTriangle(a: Vec3, b: Vec3, t: Vec3, u: Vec3, v: Vec3): boolean {
  const n = cross(sub(u, t), sub(v, t));
  const [da, db] = [dot(sub(a, t), n), dot(sub(b, t), n)];
  if (da * db >= 0) return false;
  const q = lerp(a, b, da / (da - db));
  const s1 = dot(cross(sub(u, t), sub(q, t)), n);
  const s2 = dot(cross(sub(v, u), sub(q, u)), n);
  const s3 = dot(cross(sub(t, v), sub(q, v)), n);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

/** The point of triangle abc nearest p, and its barycentric weights (Ericson, "Real-time collision detection", 5.1.5). */
export function nearestOnTriangle(p: Vec3, a: Vec3, b: Vec3, c: Vec3): { q: Vec3; w: [number, number, number] } {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return { q: a, w: [1, 0, 0] };
  const bp = sub(p, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return { q: b, w: [0, 1, 0] };
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return { q: lerp(a, b, v), w: [1 - v, v, 0] };
  }
  const cp = sub(p, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return { q: c, w: [0, 0, 1] };
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return { q: lerp(a, c, w), w: [1 - w, 0, w] };
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return { q: lerp(b, c, w), w: [0, 1 - w, w] };
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom;
  const w = vc * denom;
  return { q: [a[0] + ab[0] * v + ac[0] * w, a[1] + ab[1] * v + ac[1] * w, a[2] + ab[2] * v + ac[2] * w], w: [1 - v - w, v, w] };
}

/** The nearest points of segments p1q1 and p2q2, as shares along each (Ericson, 5.1.9). */
export function nearestOnSegments(p1: Vec3, q1: Vec3, p2: Vec3, q2: Vec3): { s: number; u: number } {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
  if (a <= 1e-24 && e <= 1e-24) return { s: 0, u: 0 };
  if (a <= 1e-24) return { s: 0, u: clamp(f / e) };
  const c = dot(d1, r);
  if (e <= 1e-24) return { s: clamp(-c / a), u: 0 };
  const b = dot(d1, d2);
  const den = a * e - b * b;
  let s = den > 1e-18 * a * e ? clamp((b * f - c * e) / den) : 0;
  let u = (b * s + f) / e;
  if (u < 0) {
    u = 0;
    s = clamp(-c / a);
  } else if (u > 1) {
    u = 1;
    s = clamp((b - c) / a);
  }
  return { s, u };
}

/** A point's distance from a triangle, with the contact's points, weights and direction. */
type At = (v: number) => Vec3;

function pointTriangle(p: At, v: number, tri: Tri): Omit<SweptContact, 'near'> {
  const { q, w } = nearestOnTriangle(p(v), p(tri[0]), p(tri[1]), p(tri[2]));
  const r = sub(p(v), q);
  const d = Math.sqrt(dot(r, r));
  const n: Vec3 = d > 1e-300 ? [r[0] / d, r[1] / d, r[2] / d] : normalOf(p, tri);
  return { d, ids: [v, tri[0], tri[1], tri[2]], coef: [1, -w[0], -w[1], -w[2]], n };
}

/** Two edges' distance, with the contact's points, weights and direction. */
function edgeEdge(p: At, [a, b]: [number, number], [c, d]: [number, number]): Omit<SweptContact, 'near'> {
  const { s, u } = nearestOnSegments(p(a), p(b), p(c), p(d));
  const r = sub(lerp(p(a), p(b), s), lerp(p(c), p(d), u));
  const l = Math.sqrt(dot(r, r));
  const n: Vec3 = l > 1e-300 ? [r[0] / l, r[1] / l, r[2] / l] : [0, 1, 0];
  return { d: l, ids: [a, b, c, d], coef: [1 - s, s, u - 1, -u], n };
}

function normalOf(p: At, [a, b, c]: Tri): Vec3 {
  const m = cross(sub(p(b), p(a)), sub(p(c), p(a)));
  const l = Math.hypot(...m) || 1;
  return [m[0] / l, m[1] / l, m[2] / l];
}

/**
 * The barrier's energy, and how it changes and how fast, at distance `d` held to `near`: −(d − near)² ln(d / near),
 * nothing from `near` out, without end at nothing.
 */
export function barrier(d: number, near: number): { e: number; g: number; h: number } {
  if (d >= near) return { e: 0, g: 0, h: 0 };
  if (d <= 0) return { e: Infinity, g: 0, h: 0 };
  const x = d - near;
  const l = Math.log(d / near);
  return { e: -x * x * l, g: -2 * x * l - (x * x) / d, h: Math.max(0, -2 * l - (4 * x) / d + (x * x) / (d * d)) };
}

/** The mesh's pairs that can meet, found, and held apart. */
export class SweptContacts {
  private next: Set<number>[];
  private edges: [number, number][];
  /** Pairs closer than `near` as the paper started: held to nine tenths of where they started. */
  private closer = new Map<string, number>();
  private joined = new Set<string>();
  /** Points through triangles as the paper starts (see `crossed`): left to contacts that keep sides. */
  private crossing = new Set<string>();

  constructor(
    private triangles: Tri[],
    edges: [number, number][],
    /** How close paper comes before it's held off. */
    readonly near: number,
    start: Vec3[],
  ) {
    this.edges = edges;
    const n = start.length;
    this.next = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of edges) {
      this.next[a].add(b);
      this.next[b].add(a);
    }
    // Touching as the paper starts (a seam in the mesh, the same paper meeting itself): left alone.
    for (const c of this.pairs(start, near)) {
      if (c.d < TOUCHING * near) this.joined.add(c.key);
      else if (c.d < near) this.closer.set(c.key, 0.9 * c.d);
    }
    // Through each other as the paper starts: left alone too, or the barrier holds them through, and deeper.
    this.crossed(start);
  }

  /**
   * Edges through triangles as the paper starts, and the pairs that see it (each end of the edge and the triangle,
   * the edge and each of the triangle's), left alone: where faces on different layers meet at a corner, the mesh
   * has one point there for all of them, and the small triangles about it lean through each other by up to a
   * couple of layers (the heart's top: 153 of them, December 2026), on the wrong side of each other from the start.
   * Held apart whichever side they're on, they'd be pushed further through.
   */
  private crossed(p: Vec3[]) {
    const index = new Map<string, number>();
    this.edges.forEach(([a, b], k) => index.set(a < b ? `${a},${b}` : `${b},${a}`, k));
    const edgeOf = (a: number, b: number) => index.get(a < b ? `${a},${b}` : `${b},${a}`)!;
    const boxOf = (ids: readonly number[]) => [0, 1, 2].map((i) => [Math.min(...ids.map((v) => p[v][i])), Math.max(...ids.map((v) => p[v][i]))]);
    const triBoxes = this.triangles.map(boxOf);
    const sizes = triBoxes.map((b) => Math.max(b[0][1] - b[0][0], b[1][1] - b[1][0], b[2][1] - b[2][0])).sort((x, y) => x - y);
    const cell = Math.max(sizes[Math.floor(sizes.length / 2)] ?? 1, 1e-6);
    const cells = new Map<string, number[]>();
    triBoxes.forEach((b, t) => {
      for (let i = Math.floor(b[0][0] / cell); i <= Math.floor(b[0][1] / cell); i++)
        for (let j = Math.floor(b[1][0] / cell); j <= Math.floor(b[1][1] / cell); j++)
          for (let l = Math.floor(b[2][0] / cell); l <= Math.floor(b[2][1] / cell); l++) {
            const key = `${i},${j},${l}`;
            const list = cells.get(key);
            if (list) list.push(t);
            else cells.set(key, [t]);
          }
    });
    this.edges.forEach(([a, b], k) => {
      const eb = boxOf([a, b]);
      const seen = new Set<number>();
      for (let i = Math.floor(eb[0][0] / cell); i <= Math.floor(eb[0][1] / cell); i++)
        for (let j = Math.floor(eb[1][0] / cell); j <= Math.floor(eb[1][1] / cell); j++)
          for (let l = Math.floor(eb[2][0] / cell); l <= Math.floor(eb[2][1] / cell); l++)
            for (const t of cells.get(`${i},${j},${l}`) ?? []) {
              if (seen.has(t)) continue;
              seen.add(t);
              const tri = this.triangles[t];
              if (tri.includes(a) || tri.includes(b) || !edgeThroughTriangle(p[a], p[b], p[tri[0]], p[tri[1]], p[tri[2]])) continue;
              for (const v of [a, b]) {
                this.joined.add(`v${v},${t}`);
                this.crossing.add(`v${v},${t}`);
              }
              for (let e = 0; e < 3; e++) {
                const m = edgeOf(tri[e], tri[(e + 1) % 3]);
                this.joined.add(k < m ? `e${k},${m}` : `e${m},${k}`);
              }
            }
    });
  }

  /** Whether a point and a triangle went through each other as the paper started, and so are left to contacts with sides. */
  through(v: number, t: number) {
    return this.crossing.has(`v${v},${t}`);
  }

  /** Whether point v is a corner of triangle t or next to one: across a fold lying flat, that's the fold. */
  private beside(v: number, t: Tri) {
    return t[0] === v || t[1] === v || t[2] === v || this.next[v].has(t[0]) || this.next[v].has(t[1]) || this.next[v].has(t[2]);
  }

  /** Whether two edges meet or are next to each other. */
  private touching([a, b]: [number, number], [c, d]: [number, number]) {
    return [a, b].some((v) => v === c || v === d || this.next[v].has(c) || this.next[v].has(d));
  }

  /**
   * Candidate pairs whose boxes (each corner's from `p` to `p + step`, if given, grown by `grow`) overlap: points
   * against triangles and edges against edges, each once, in a fixed order.
   */
  private candidates(p: Vec3[], grow: number, step?: Float64Array): Pair[] {
    const lo = (v: number, i: number) => Math.min(p[v][i], step ? p[v][i] + step[3 * v + i] : Infinity) - grow;
    const hi = (v: number, i: number) => Math.max(p[v][i], step ? p[v][i] + step[3 * v + i] : -Infinity) + grow;
    const boxOf = (ids: readonly number[]) => [0, 1, 2].map((i) => [Math.min(...ids.map((v) => lo(v, i))), Math.max(...ids.map((v) => hi(v, i)))]);
    const triBoxes = this.triangles.map((t) => boxOf(t));
    const edgeBoxes = this.edges.map((e) => boxOf(e));
    const pointBoxes = p.map((_, v) => boxOf([v]));
    // A grid about the size of a typical triangle's box.
    const sizes = triBoxes.map((b) => Math.max(b[0][1] - b[0][0], b[1][1] - b[1][0], b[2][1] - b[2][0])).sort((x, y) => x - y);
    const cell = Math.max(4 * grow, sizes[Math.floor(sizes.length / 2)] ?? 1, 1e-6);
    const span = (b: number[][]) => b.map((r) => [Math.floor(r[0] / cell), Math.floor(r[1] / cell)]);
    const triCells = new Map<string, number[]>();
    const edgeCells = new Map<string, number[]>();
    const put = (into: Map<string, number[]>, b: number[][], k: number) => {
      const [x, y, z] = span(b);
      for (let i = x[0]; i <= x[1]; i++)
        for (let j = y[0]; j <= y[1]; j++)
          for (let l = z[0]; l <= z[1]; l++) {
            const key = `${i},${j},${l}`;
            const list = into.get(key);
            if (list) list.push(k);
            else into.set(key, [k]);
          }
    };
    triBoxes.forEach((b, k) => put(triCells, b, k));
    edgeBoxes.forEach((b, k) => put(edgeCells, b, k));
    const overlap = (a: number[][], b: number[][]) => a.every((r, i) => r[0] <= b[i][1] && b[i][0] <= r[1]);
    const out: Pair[] = [];
    // Points against triangles.
    pointBoxes.forEach((b, v) => {
      const seen = new Set<number>();
      const [x, y, z] = span(b);
      for (let i = x[0]; i <= x[1]; i++)
        for (let j = y[0]; j <= y[1]; j++)
          for (let l = z[0]; l <= z[1]; l++)
            for (const t of triCells.get(`${i},${j},${l}`) ?? []) {
              if (seen.has(t)) continue;
              seen.add(t);
              if (!this.beside(v, this.triangles[t]) && overlap(b, triBoxes[t]) && !this.joined.has(`v${v},${t}`)) out.push({ v, t });
            }
    });
    // Edges against edges, each pair once.
    edgeBoxes.forEach((b, k) => {
      const seen = new Set<number>();
      const [x, y, z] = span(b);
      for (let i = x[0]; i <= x[1]; i++)
        for (let j = y[0]; j <= y[1]; j++)
          for (let l = z[0]; l <= z[1]; l++)
            for (const m of edgeCells.get(`${i},${j},${l}`) ?? []) {
              if (m <= k || seen.has(m)) continue;
              seen.add(m);
              if (!this.touching(this.edges[k], this.edges[m]) && overlap(b, edgeBoxes[m]) && !this.joined.has(`e${k},${m}`)) out.push({ e: [k, m] });
            }
    });
    return out;
  }

  private keyOf(pair: Pair) {
    return 'v' in pair ? `v${pair.v},${pair.t}` : `e${pair.e[0]},${pair.e[1]}`;
  }

  private measure(p: Vec3[] | At, pair: Pair) {
    const at: At = typeof p === 'function' ? p : (v) => p[v];
    return 'v' in pair ? pointTriangle(at, pair.v, this.triangles[pair.t]) : edgeEdge(at, this.edges[pair.e[0]], this.edges[pair.e[1]]);
  }

  private pairs(p: Vec3[], within: number) {
    return this.candidates(p, within).flatMap((pair) => {
      const c = this.measure(p, pair);
      return c.d < within ? [{ ...c, key: this.keyOf(pair), pair }] : [];
    });
  }

  /** The contacts the barrier holds now: pairs closer than the gap they're held to. */
  active(p: Vec3[]): (SweptContact & { pair: Pair })[] {
    return this.pairs(p, this.near).flatMap((c) => {
      const near = this.closer.get(c.key) ?? this.near;
      return c.d < near ? [{ d: c.d, ids: c.ids, coef: c.coef, n: c.n, near, pair: c.pair }] : [];
    });
  }

  /** A contact found by `active`, as it is with the points at `p`. */
  again(p: Vec3[], c: { pair: Pair; near: number }): SweptContact {
    return { ...this.measure(p, c.pair), near: c.near };
  }

  /**
   * How far along `step` (from `p`, each point by its three entries) the paper can go, at most 1, before any point
   * comes to a triangle or any edge to an edge: stopping at a tenth of the distance each pair started at.
   */
  toi(p: Vec3[], step: Float64Array): number {
    let far = 0;
    for (let i = 0; i < step.length; i++) far = Math.max(far, Math.abs(step[i]));
    if (!far) return 1;
    let best = 1;
    for (const pair of this.candidates(p, 0, step)) best = Math.min(best, this.firstMeeting(p, step, pair, best));
    return best;
  }

  /** Additive continuous collision detection (Li et al., "Codimensional incremental potential contact", 2021). */
  private firstMeeting(p: Vec3[], step: Float64Array, pair: Pair, until: number): number {
    const ids = 'v' in pair ? [pair.v, ...this.triangles[pair.t]] : [...this.edges[pair.e[0]], ...this.edges[pair.e[1]]];
    // Each point's move, less their average: how fast the pair can close, at most.
    const mean = [0, 1, 2].map((i) => ids.reduce((a, v) => a + step[3 * v + i], 0) / 4);
    const speed = ids.map((v) => Math.hypot(step[3 * v] - mean[0], step[3 * v + 1] - mean[1], step[3 * v + 2] - mean[2]));
    const lp = 'v' in pair ? speed[0] + Math.max(speed[1], speed[2], speed[3]) : Math.max(speed[0], speed[1]) + Math.max(speed[2], speed[3]);
    if (lp <= 0) return Infinity;
    const at = (t: number): At => (v) => [p[v][0] + t * step[3 * v], p[v][1] + t * step[3 * v + 1], p[v][2] + t * step[3 * v + 2]];
    let d = this.measure(p, pair).d;
    const stop = SHORT * d;
    let t = 0;
    let tl = ((1 - SHORT) * d) / lp;
    for (let it = 0; it < 500; it++) {
      d = this.measure(at(t + tl), pair).d;
      if (t > 0 && d < stop) return t;
      t += tl;
      if (t > until) return Infinity;
      tl = (0.9 * d) / lp;
    }
    return t;
  }
}
