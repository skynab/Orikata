import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../types';
import { gridMesh, topology, type Tri } from './mesh';
import { hingeAngle, hingeGradient, solve } from './solver';

/** The point index at column i, row j of a grid nx cells wide. */
const at = (nx: number) => (i: number, j: number) => j * (nx + 1) + i;

describe('bending meshes', () => {
  it('finds each edge once, and a hinge wherever two triangles share an edge', () => {
    const { triangles } = gridMesh(1, 1, 2, 2);
    const { edges, hinges } = topology(triangles);
    // A 2 × 2 grid of squares, each split in two: 12 sides of squares and 4 diagonals; every inner edge is a hinge.
    expect(edges).toHaveLength(16);
    expect(hinges).toHaveLength(16 - 8);
  });
});

describe('the fold angle', () => {
  const p: Vec3[] = [
    [0, 0, 0],
    [1, 0.1, 0],
    [0.4, 0.3, 0.9],
    [0.6, -0.5, -0.7],
  ];
  const h = { a: 0, b: 1, c: 2, d: 3 };

  it('is 0 lying flat and grows as the paper folds', () => {
    const flat: Vec3[] = [
      [0, 0, 0],
      [1, 0, 0],
      [0.5, 0, 1],
      [0.5, 0, -1],
    ];
    expect(hingeAngle(flat, h)).toBeCloseTo(0, 12);
    // The corner beyond the edge raised to 45°.
    const raised: Vec3[] = [...flat.slice(0, 3), [0.5, Math.SQRT1_2, -Math.SQRT1_2]];
    expect(Math.abs(hingeAngle(raised, h))).toBeCloseTo(Math.PI / 4, 12);
  });

  it('has the gradient finite differences give', () => {
    const g = hingeGradient(p, h);
    const eps = 1e-6;
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 3; k++) {
        const plus = p.map((q) => [...q] as Vec3);
        const minus = p.map((q) => [...q] as Vec3);
        plus[i][k] += eps;
        minus[i][k] -= eps;
        expect(g[i][k]).toBeCloseTo((hingeAngle(plus, h) - hingeAngle(minus, h)) / (2 * eps), 6);
      }
    }
  });
});

describe('solving', () => {
  /** A strip 1 long and 0.2 wide, its left end held, its right end brought in to 0.64 from it: it arches. */
  const arch = () => {
    const nx = 20;
    const nz = 4;
    const { points: rest, triangles } = gridMesh(1, 0.2, nx, nz);
    const id = at(nx);
    // A hair of lift in the middle, so it arches up rather than down.
    const points = rest.map(([x, y, z]): Vec3 => [x, y + 0.001 * Math.sin(Math.PI * (x + 0.5)), z]);
    const ends = (i: number) => Array.from({ length: nz + 1 }, (_, j) => id(i, j));
    return solve({
      points,
      rest,
      triangles,
      pinned: ends(0),
      goals: ends(nx).map((v) => ({ vertex: v, to: [-0.5 + 0.64, 0, rest[v][2]] as Vec3 })),
    });
  };

  it('arches a strip brought in at one end, keeping every triangle its shape', () => {
    const { frames, strain } = arch();
    const final = frames.at(-1)!;
    // Within 0.02% of their length: on a 15 cm sheet, a thirtieth of a millimetre.
    expect(strain).toBeLessThan(2e-4);
    // The middle rises well clear of the table, and the right end reaches its goal.
    const top = Math.max(...final.map((q) => q[1]));
    expect(top).toBeGreaterThan(0.15);
    // (The last pass on lengths lets it give a little: within half a percent of the strip's length.)
    expect(Math.abs(final[at(20)(20, 2)][0] - 0.14)).toBeLessThan(5e-3);
    // Each stage is kept, rising in turn.
    expect(frames).toHaveLength(12);
    expect(Math.max(...frames[1].map((q) => q[1]))).toBeLessThan(top);
  });

  it('gives the same paper every time', () => {
    expect(arch()).toEqual(arch());
  });

  it('twists a strip whose far end turns a quarter turn about its length', () => {
    const nx = 20;
    const nz = 4;
    const { points, triangles } = gridMesh(1, 0.2, nx, nz);
    const id = at(nx);
    const ends = (i: number) => Array.from({ length: nz + 1 }, (_, j) => id(i, j));
    const { frames, strain } = solve({
      points,
      triangles,
      pinned: ends(0),
      // The far end stood on edge, a little nearer, as a twisted strip draws in.
      goals: ends(nx).map((v) => ({ vertex: v, to: [0.49, points[v][2], 0] as Vec3 })),
    });
    const final = frames.at(-1)!;
    const end = ends(nx).map((v) => final[v]);
    expect(strain).toBeLessThan(5e-3);
    // The far end stands up (its width now runs up and down), and the paper stays one piece in between.
    expect(Math.max(...end.map((q) => q[1])) - Math.min(...end.map((q) => q[1]))).toBeGreaterThan(0.18);
    expect(Math.max(...end.map((q) => Math.abs(q[2])))).toBeLessThan(0.02);
  });

  it('keeps a sheet pushed down onto another from passing through it', () => {
    const gap = 0.01;
    const below = gridMesh(0.6, 0.6, 6, 6);
    const above = gridMesh(0.4, 0.4, 4, 4, [0, gap, 0]);
    const offset = below.points.length;
    const triangles: Tri[] = [...below.triangles, ...above.triangles.map((t) => t.map((v) => v + offset) as Tri)];
    const points = [...below.points, ...above.points];
    const middle = offset + 2 * 5 + 2;
    const { frames } = solve({
      points,
      triangles,
      pinned: below.points.map((_, v) => v),
      goals: [{ vertex: middle, to: [0, -0.1, 0], compliance: 1e-4 }],
      thickness: gap,
    });
    // The sheet below stays put, and every point of the one above stays at least about a gap over it, all the way.
    for (const frame of frames) {
      expect(frame.slice(0, offset)).toEqual(below.points);
      expect(Math.min(...frame.slice(offset).map((q) => q[1]))).toBeGreaterThan(gap * 0.9);
    }
  });
});

describe('edges kept apart', () => {
  // Two strips crossing like the links of a chain, one over the other: no corner of either is over the other, so
  // only their edges can meet. The upper one is led down through the lower, held still.
  const crossed = (edgeContacts: boolean, swept = false) => {
    const points: Vec3[] = [
      [-1, 0.002, -0.05],
      [1, 0.002, -0.05],
      [1, 0.002, 0.05],
      [-1, 0.002, 0.05],
      [-0.05, 0, -1],
      [0.05, 0, -1],
      [0.05, 0, 1],
      [-0.05, 0, 1],
    ];
    const triangles: Tri[] = [
      [0, 1, 2],
      [0, 2, 3],
      [4, 5, 6],
      [4, 6, 7],
    ];
    const { frames } = solve({
      points,
      triangles,
      pinned: [4, 5, 6, 7],
      guides: [0, 1, 2, 3].map((v) => ({ ids: [v], weights: [1], path: [[points[v][0], -0.002, points[v][2]] as Vec3] })),
      thickness: 0.0007,
      stages: 4,
      edgeContacts,
      swept,
    });
    const p = frames[frames.length - 1];
    // The upper strip's long edges, where they pass over the lower strip's.
    return Math.min(
      ...[
        [0, 1],
        [3, 2],
      ].flatMap(([a, b]) => [-0.05, 0.05].map((x) => p[a][1] + ((x - p[a][0]) / (p[b][0] - p[a][0])) * (p[b][1] - p[a][1]))),
    );
  };

  it('passes edge through edge with corners alone kept out of faces', () => {
    expect(crossed(false)).toBeLessThan(0);
  });

  it('keeps the edges a gap apart with edge contacts', () => {
    expect(crossed(true)).toBeGreaterThan(0.0003);
  });
});

describe('swept contacts', () => {
  it('keeps chain-link strips apart, edges and all', () => {
    // As above, the upper strip led down through the lower, with contacts that keep no sides.
    const points: Vec3[] = [
      [-1, 0.002, -0.05],
      [1, 0.002, -0.05],
      [1, 0.002, 0.05],
      [-1, 0.002, 0.05],
      [-0.05, 0, -1],
      [0.05, 0, -1],
      [0.05, 0, 1],
      [-0.05, 0, 1],
    ];
    const triangles: Tri[] = [
      [0, 1, 2],
      [0, 2, 3],
      [4, 5, 6],
      [4, 6, 7],
    ];
    const { frames } = solve({
      points,
      triangles,
      pinned: [4, 5, 6, 7],
      guides: [0, 1, 2, 3].map((v) => ({ ids: [v], weights: [1], path: [[points[v][0], -0.002, points[v][2]] as Vec3] })),
      thickness: 0.0007,
      stages: 4,
      swept: true,
    });
    for (const p of frames) {
      for (const [a, b] of [
        [0, 1],
        [3, 2],
      ])
        for (const x of [-0.05, 0.05]) expect(p[a][1] + ((x - p[a][0]) / (p[b][0] - p[a][0])) * (p[b][1] - p[a][1])).toBeGreaterThan(0);
    }
  });

  it('never lets a point through a triangle, however far it is led in one go', () => {
    // A small triangle led straight down through a big one held still, in a single stage.
    const points: Vec3[] = [
      [-0.02, 0.01, -0.02],
      [0.02, 0.01, -0.02],
      [0, 0.01, 0.02],
      [-1, 0, -1],
      [1, 0, -1],
      [0, 0, 1],
    ];
    const { frames } = solve({
      points,
      triangles: [
        [0, 1, 2],
        [3, 4, 5],
      ],
      pinned: [3, 4, 5],
      guides: [0, 1, 2].map((v) => ({ ids: [v], weights: [1], path: [[points[v][0], -0.5, points[v][2]] as Vec3] })),
      thickness: 0.0007,
      stages: 1,
      swept: true,
    });
    for (const p of frames) for (const v of [0, 1, 2]) expect(p[v][1]).toBeGreaterThan(0);
  });
});
