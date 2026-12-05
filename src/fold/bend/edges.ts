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

const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const cross = (p: Vec3, q: Vec3): Vec3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/**
 * Two edges' closest points, as shares along each (each within its edge, give or take `slack`, or null), and the
 * direction across from the second to the first, turned to lie with `towards` (if given).
 */
function across(p: Vec3[], a: number, b: number, c: number, d: number, towards?: Vec3, slack = 0) {
  const e1 = sub(p[b], p[a]);
  const e2 = sub(p[d], p[c]);
  const r = sub(p[a], p[c]);
  const [A, B, C, D, E] = [dot(e1, e1), dot(e1, e2), dot(e2, e2), dot(e1, r), dot(e2, r)];
  const den = A * C - B * B;
  if (den <= PARALLEL * A * C) return null;
  const s = (B * E - C * D) / den;
  const u = (A * E - B * D) / den;
  if (s < -slack || s > 1 + slack || u < -slack || u > 1 + slack) return null;
  const m = cross(e1, e2);
  const k = (towards && dot(m, towards) < 0 ? -1 : 1) / Math.sqrt(dot(m, m));
  const n: Vec3 = [m[0] * k, m[1] * k, m[2] * k];
  const P1 = [0, 1, 2].map((i) => p[a][i] + s * e1[i]) as Vec3;
  const P2 = [0, 1, 2].map((i) => p[c][i] + u * e2[i]) as Vec3;
  return { s, u, n, dist: dot(sub(P1, P2), n) };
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
    const { edges, thickness } = this;
    const reach = 4 * thickness;
    // Edges by cell of a grid, each in every cell its box (grown by the reach) touches.
    const boxes = edges.map(([a, b]) => [0, 1, 2].map((i) => [Math.min(p[a][i], p[b][i]) - reach / 2, Math.max(p[a][i], p[b][i]) + reach / 2]));
    const lengths = edges.map(([a, b]) => Math.sqrt(dot(sub(p[b], p[a]), sub(p[b], p[a])))).sort((x, y) => x - y);
    const cell = Math.max(2 * reach, lengths[Math.floor(lengths.length / 2)] ?? 1);
    const grid = new Map<string, number[]>();
    boxes.forEach((bx, k) => {
      const [lo, hi] = [bx.map((r) => Math.floor(r[0] / cell)), bx.map((r) => Math.floor(r[1] / cell))];
      for (let i = lo[0]; i <= hi[0]; i++)
        for (let j = lo[1]; j <= hi[1]; j++)
          for (let l = lo[2]; l <= hi[2]; l++) {
            const key = `${i},${j},${l}`;
            const list = grid.get(key);
            if (list) list.push(k);
            else grid.set(key, [k]);
          }
    });
    const E = edges.length;
    const tried = new Set<number>();
    const kept = new Map<number, { n: Vec3; gap: number }>();
    const out: EdgePair[] = [];
    // Cell by cell, in the order they were first filled, so the same paper finds the same pairs in turn.
    for (const list of grid.values()) {
      for (let x = 0; x < list.length; x++)
        for (let y = x + 1; y < list.length; y++) {
          const [i, j] = list[x] < list[y] ? [list[x], list[y]] : [list[y], list[x]];
          const id = i * E + j;
          if (tried.has(id)) continue;
          tried.add(id);
          const [bi, bj] = [boxes[i], boxes[j]];
          if (bi[0][1] < bj[0][0] || bj[0][1] < bi[0][0] || bi[1][1] < bj[1][0] || bj[1][1] < bi[1][0] || bi[2][1] < bj[2][0] || bj[2][1] < bi[2][0]) continue;
          const [a, b] = edges[i];
          const [c, d] = edges[j];
          // Edges meeting, or next to each other: across a fold lying flat, that's the fold.
          if ([a, b].some((v) => v === c || v === d || this.next[v].has(c) || this.next[v].has(d))) continue;
          if (this.skip?.(i, j)) continue;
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
    this.seen = kept;
    return out;
  }
}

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
