import type { Vec3 } from '../types';

/**
 * Edges kept from passing through each other (see BendProblem.edgeContacts): two triangles can cross like the links
 * of a chain, each with an edge through the other and none of their corners through either, which keeping corners
 * out of triangles (solver.ts's `nearPairs`) never sees. The heart's top, folded down out from under the white
 * triangles, crossed so by up to 0.0033 at the bent frames and 0.0051 between them (December 2026).
 *
 * Two edges near each other are kept apart across them (along their cross product), on the side they were first
 * seen on: an edge can't get to the other side of another without passing through it, or round its end, where the
 * pair no longer counts. Which way is across is followed from search to search, so it doesn't flip as the edges
 * turn; a pair that drifts apart, or past an end, is forgotten, and seen afresh if it comes back (paper can pass
 * round the end of an edge, or wrap round a layer's edge, and come back on its other side). Nearly parallel edges
 * are left to the corners: there's no telling which side of each other they're on.
 */

/** Edge `a`–`b` near edge `c`–`d`, which way is across from the second to the first, and the gap kept. */
export interface EdgePair {
  a: number;
  b: number;
  c: number;
  d: number;
  /** Followed from search to search: the pair's own, updated each time it's found. */
  seen: { n: Vec3; gap: number };
  gap: number;
}

/** An edge pair as it is now: how far apart across (below 0, through), the points it moves, by how much, and which way. */
export interface EdgeContact {
  dist: number;
  ids: number[];
  coef: number[];
  n: Vec3;
}

/** Edges more nearly parallel than this (the sine of the angle between them, squared) are left to the corners. */
const PARALLEL = 0.01;

/**
 * Two edges' closest points, as shares along each (each within its edge, give or take `slack`, or null), and the
 * direction across from the second to the first, turned to lie with `towards` (if given). In plain numbers, as it's
 * worked out for every pair of edges near each other at every step of the solver: the frog's legs spent a fifth of
 * their time making little arrays here (December 2026). Each sum is taken in the order the vector helpers took it.
 */
function across(p: Vec3[], a: number, b: number, c: number, d: number, towards?: Vec3, slack = 0) {
  const [pa, pb, pc, pd] = [p[a], p[b], p[c], p[d]];
  const e10 = pb[0] - pa[0];
  const e11 = pb[1] - pa[1];
  const e12 = pb[2] - pa[2];
  const e20 = pd[0] - pc[0];
  const e21 = pd[1] - pc[1];
  const e22 = pd[2] - pc[2];
  const r0 = pa[0] - pc[0];
  const r1 = pa[1] - pc[1];
  const r2 = pa[2] - pc[2];
  const A = e10 * e10 + e11 * e11 + e12 * e12;
  const B = e10 * e20 + e11 * e21 + e12 * e22;
  const C = e20 * e20 + e21 * e21 + e22 * e22;
  const D = e10 * r0 + e11 * r1 + e12 * r2;
  const E = e20 * r0 + e21 * r1 + e22 * r2;
  const den = A * C - B * B;
  if (den <= PARALLEL * A * C) return null;
  const s = (B * E - C * D) / den;
  const u = (A * E - B * D) / den;
  if (s < -slack || s > 1 + slack || u < -slack || u > 1 + slack) return null;
  const m0 = e11 * e22 - e12 * e21;
  const m1 = e12 * e20 - e10 * e22;
  const m2 = e10 * e21 - e11 * e20;
  const k = (towards && m0 * towards[0] + m1 * towards[1] + m2 * towards[2] < 0 ? -1 : 1) / Math.sqrt(m0 * m0 + m1 * m1 + m2 * m2);
  const n: Vec3 = [m0 * k, m1 * k, m2 * k];
  const dist = (pa[0] + s * e10 - (pc[0] + u * e20)) * n[0] + (pa[1] + s * e11 - (pc[1] + u * e21)) * n[1] + (pa[2] + s * e12 - (pc[2] + u * e22)) * n[2];
  return { s, u, n, dist };
}

/** An edge pair as it is now (see `EdgeContact`), or null if it no longer counts. */
export function edgeContactNow(p: Vec3[], { a, b, c, d, seen }: EdgePair): EdgeContact | null {
  const x = across(p, a, b, c, d, seen.n, 0.05);
  if (!x) return null;
  return { dist: x.dist, ids: [a, b, c, d], coef: [1 - x.s, x.s, x.u - 1, -x.u], n: x.n };
}

/** Finds edges near other edges, as they may be before the next search, each pair with the side it was first seen on. */
export class EdgeContacts {
  private next: Set<number>[];
  private seen = new Map<number, { n: Vec3; gap: number }>();

  constructor(
    private edges: [number, number][],
    private thickness: number,
    /** Edges that can't cross: both kept still, say. */
    private skip?: (i: number, j: number) => boolean,
  ) {
    const n = Math.max(0, ...edges.flat()) + 1;
    this.next = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of edges) {
      this.next[a].add(b);
      this.next[b].add(a);
    }
  }

  near(p: Vec3[]): EdgePair[] {
    const { edges, thickness, next } = this;
    const reach = 4 * thickness;
    const E = edges.length;
    // Each edge's box, grown by the reach: lowest and highest x, y and z in turn.
    const boxes = new Float64Array(6 * E);
    const lengths = new Float64Array(E);
    for (let k = 0; k < E; k++) {
      const [qa, qb] = [p[edges[k][0]], p[edges[k][1]]];
      for (let i = 0; i < 3; i++) {
        boxes[6 * k + 2 * i] = Math.min(qa[i], qb[i]) - reach / 2;
        boxes[6 * k + 2 * i + 1] = Math.max(qa[i], qb[i]) + reach / 2;
      }
      const [x, y, z] = [qb[0] - qa[0], qb[1] - qa[1], qb[2] - qa[2]];
      lengths[k] = Math.sqrt(x * x + y * y + z * z);
    }
    lengths.sort();
    const cell = Math.max(2 * reach, lengths[Math.floor(lengths.length / 2)] ?? 1);
    // Edges by cell of a grid, each in every cell its box touches, the cells kept in the order they were first
    // filled.
    const grid = new Map<number | string, number[]>();
    const add = (key: number | string, k: number) => {
      const list = grid.get(key);
      if (list) list.push(k);
      else grid.set(key, [k]);
    };
    for (let k = 0; k < E; k++) {
      const [x0, x1] = [Math.floor(boxes[6 * k] / cell), Math.floor(boxes[6 * k + 1] / cell)];
      const [y0, y1] = [Math.floor(boxes[6 * k + 2] / cell), Math.floor(boxes[6 * k + 3] / cell)];
      const [z0, z1] = [Math.floor(boxes[6 * k + 4] / cell), Math.floor(boxes[6 * k + 5] / cell)];
      for (let i = x0; i <= x1; i++)
        for (let j = y0; j <= y1; j++)
          for (let l = z0; l <= z1; l++) add(cellKey(i, j, l), k);
    }
    const tried = new PairSet(E);
    const kept = new Map<number, { n: Vec3; gap: number }>();
    const out: EdgePair[] = [];
    // Cell by cell, in the order they were first filled, so the same paper finds the same pairs in turn. Whether two
    // edges' boxes meet, and whether they're next to each other, doesn't depend on the cell they're met in, so a pair
    // is looked up among those tried only once it's passed both, as most don't.
    for (const list of grid.values()) {
      for (let x = 0; x < list.length; x++) {
        const bx = 6 * list[x];
        const [x0, x1, y0, y1, z0, z1] = [boxes[bx], boxes[bx + 1], boxes[bx + 2], boxes[bx + 3], boxes[bx + 4], boxes[bx + 5]];
        for (let y = x + 1; y < list.length; y++) {
          const by = 6 * list[y];
          if (x1 < boxes[by] || boxes[by + 1] < x0 || y1 < boxes[by + 2] || boxes[by + 3] < y0 || z1 < boxes[by + 4] || boxes[by + 5] < z0) continue;
          let [i, j] = [list[x], list[y]];
          if (j < i) [i, j] = [j, i];
          const [a, b] = edges[i];
          const [c, d] = edges[j];
          // Edges meeting, or next to each other: across a fold lying flat, that's the fold.
          if (a === c || a === d || next[a].has(c) || next[a].has(d) || b === c || b === d || next[b].has(c) || next[b].has(d)) continue;
          if (this.skip?.(i, j)) continue;
          if (!tried.add(i, j)) continue;
          const id = i * E + j;
          const before = this.seen.get(id);
          const hit = across(p, a, b, c, d, before?.n);
          if (!hit || Math.abs(hit.dist) > reach) continue;
          let seen = before;
          if (seen) seen.n = hit.n;
          else {
            // First seen: on the side it's on, a gap from the other, or less if it's closer.
            const side = hit.dist >= 0 ? 1 : -1;
            seen = { n: hit.n.map((v) => v * side) as Vec3, gap: Math.min(thickness, Math.max(Math.abs(hit.dist), thickness / 4)) };
          }
          kept.set(id, seen);
          out.push({ a, b, c, d, seen, gap: seen.gap });
        }
      }
    }
    this.seen = kept;
    return out;
  }
}

/**
 * Pairs of edges (i < j, of `n`) looked at already in one search: a hash set of i·n + j in plain numbers, where a
 * `Set` of them took as long as the looking (the frog's legs meet a few million pairs in a cell together).
 */
class PairSet {
  private keys: Float64Array;
  private size = 0;
  constructor(private n: number) {
    this.keys = new Float64Array(1024).fill(-1);
  }

  /** Adds a pair, and whether it's new. */
  add(i: number, j: number): boolean {
    if (2 * (this.size + 1) > this.keys.length) this.grow();
    const id = i * this.n + j;
    const mask = this.keys.length - 1;
    for (let h = hash(id) & mask; ; h = (h + 1) & mask) {
      const at = this.keys[h];
      if (at === id) return false;
      if (at < 0) {
        this.keys[h] = id;
        this.size++;
        return true;
      }
    }
  }

  private grow() {
    const old = this.keys;
    this.keys = new Float64Array(2 * old.length).fill(-1);
    const mask = this.keys.length - 1;
    for (const id of old) {
      if (id < 0) continue;
      let h = hash(id) & mask;
      while (this.keys[h] >= 0) h = (h + 1) & mask;
      this.keys[h] = id;
    }
  }
}

/** Spreads a pair's number over the table's slots. */
function hash(id: number): number {
  const lo = id >>> 0;
  const hi = (id / 4294967296) >>> 0;
  return Math.imul(lo ^ Math.imul(hi, 0x9e3779b1), 0x85ebca6b) ^ (lo >>> 15);
}

/**
 * A grid cell's key, by its places: a number while they're all small enough for three to fit in a double exactly
 * (built and looked up at every search, text keys took a good share of a bend's time), else text.
 */
export function cellKey(i: number, j: number, k: number): number | string {
  return Math.abs(i) < CELLS && Math.abs(j) < CELLS && Math.abs(k) < CELLS ? (i * 2 * CELLS + j) * 2 * CELLS + k : `${i},${j},${k}`;
}
const CELLS = 131072;

/** Keeps two edges at least their gap apart, on their side, moving both (as solver.ts's `separate`). */
export function separateEdge(p: Vec3[], w: number[], pair: EdgePair) {
  const now = edgeContactNow(p, pair);
  if (!now) return;
  const c = now.dist - pair.gap;
  if (c >= 0) return;
  let denom = 0;
  now.ids.forEach((v, k) => (denom += w[v] * now.coef[k] * now.coef[k]));
  if (denom < 1e-18) return;
  const dl = -c / denom;
  now.ids.forEach((v, k) => {
    const m = w[v] * now.coef[k] * dl;
    p[v][0] += m * now.n[0];
    p[v][1] += m * now.n[1];
    p[v][2] += m * now.n[2];
  });
}

/** Whether two edges have gone through each other by more than a tenth of a gap. */
export function edgeThrough(p: Vec3[], pair: EdgePair, thickness: number): boolean {
  const now = edgeContactNow(p, pair);
  return !!now && now.dist < -thickness / 10;
}
