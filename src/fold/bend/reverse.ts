import { fixedPose, type Transition } from '../animate';
import { SLACK } from '../animate/types';
import { LAYER_GAP } from '../frames';
import type { FoldFrame, Vec2, Vec3 } from '../types';
import { meshFrame } from './frame';
import { frameKey, remembered } from './memo';
import { topology } from './mesh';
import { solve } from './solver';

/**
 * A fold that bends on the way (docs/clipping-plan.md, part 2, the reverse folds): it ends flat, as folded, but plays
 * through bent paper, so a point turned in between layers doesn't pass through them. Rigid paper can't: the point
 * swings in and lands among layers that stay put on both sides, cutting through about a stack's thickness of them
 * (0.0077 on the crane's neck), where real paper bends the layers either side apart near the corner.
 */
export interface BentWay {
  /** How far from the corner (the crease's still end, where the moving paper turns) paper that stays put may bend. */
  near?: number;
  /** The longest edge of a triangle of bending paper, on the sheet. */
  mesh?: number;
  /** The frames it passes through, each the paper brought to rest along the way (guided, the solver's iterations aren't used). */
  stages?: number;
  /**
   * 'loose': paper counts as staying put, and the moving paper's corners as the corner, if they move no more than the
   * few layers' gap stacked paper moves by as its layers are numbered again (`SLACK`), rather than not at all. Where a
   * hinge's ends rise a layer or two as the stack is renumbered (the heart's top, folded down out from under the white
   * triangles), judged exactly there's no corner, so no paper staying put can bend. Not the default: judged loosely,
   * the folds bent on the way before it went deeper, the pinwheel's squashes from 3.1 and 4.7 layers to 10.6 and 8.7,
   * the fox's tail from 4.8 to 9.6, the penguin's head from 4.9 to 7.0 (December 2026).
   */
  still?: 'loose';
  /**
   * Keep edges from passing through each other as well as corners through paper (see edges.ts), where triangles
   * would otherwise cross like the links of a chain. The crane's neck, from 0.0037 to 0.0032 (December 2026); the
   * swallow's second wing barely changes (0.0037 to 0.0036), and the heart's top goes deeper (0.0051 to 0.0061).
   * Not the default: it takes up to twice as long to solve.
   */
  edges?: boolean;
  /** Never pass paper through paper on the way (see bend/swept.ts): contacts without sides, every move checked along its way. */
  swept?: boolean;
}

const NEAR = 0.08;
const MESH = 0.06;
const STAGES = 16;
/** How readily creases give, as bendFrame has it. */
const CREASE_COMPLIANCE = 0.1;
/** How readily the paper strays from the way rigid paper goes (see BendProblem.compliance.guide). */
const GUIDE_COMPLIANCE = 1e-2;

/**
 * The frames a fold passes through, bent: `end` (the fold's flat result) meshed, every point guided along the way the
 * paper goes rigidly (`rigid`, the step as it plays now, from the frame before to `end`), with layers kept on the
 * sides `end` stacks them, so where the rigid motion takes paper through paper, the layers near the corner give
 * way, bending apart, instead. The paper that moves bends too, and any that stays put within `near` of the corner.
 * The first frame points each triangle back at the face before the step it comes from; the last is the paper as it
 * lands, close to `end` (within a few layers, where they were held apart), which the step plays to before it rests
 * on `end`.
 */
export function bentWay(end: FoldFrame, rigid: Transition, way: BentWay = {}): FoldFrame[] {
  // The rigid motion's every pose follows from where each face starts and ends.
  const key = `bentWay ${frameKey(end)} ${JSON.stringify(rigid.faces.map((f) => f.before))} ${JSON.stringify(way)}`;
  return remembered(key, () => solveBentWay(end, rigid, way));
}

function solveBentWay(end: FoldFrame, rigid: Transition, way: BentWay): FoldFrame[] {
  const stages = way.stages ?? STAGES;
  const [startPose, endPose] = [fixedPose(rigid, 0), fixedPose(rigid, 1)];
  // Paper that stays put, and the corner: the moving paper's corners that stay put, along the crease (see `still`).
  const STILL = way.still === 'loose' ? SLACK : 1e-6;
  const moves = rigid.faces.map((_, f) => startPose[f].some((q, j) => dist(q, endPose[f][j]) > STILL));
  const corner: Vec2[] = [];
  rigid.faces.forEach((_, f) => {
    if (moves[f]) startPose[f].forEach((q, j) => dist(q, endPose[f][j]) < STILL && corner.push([q[0], q[2]]));
  });
  const near = way.near ?? NEAR;
  const flex = rigid.faces.flatMap((_, f) => {
    const [x, z] = centre(endPose[f]);
    return moves[f] || corner.some((c) => Math.hypot(c[0] - x, c[1] - z) < near) ? [f] : [];
  });
  const { paper, triangles, parent } = meshFrame(end, flex, way.mesh ?? MESH, undefined, apart(end, flex));

  // Each point placed as its face is, through the step.
  const faceOf = paper.map(() => -1);
  triangles.forEach((t, n) => t.forEach((v) => faceOf[v] < 0 && (faceOf[v] = parent[n])));
  // Not set down on the table, which lifts all the paper while any dips below it, nor picked up off it (as the
  // rigid motion picks the model up to swing the point under it): the step is set down as it plays. Picked up, the
  // paper rises a long way between frames, and the bent triangles' own moves between them, each a screw, part the
  // small ones' corners on the way.
  const still = rigid.faces.findIndex((_, f) => !moves[f]);
  const rigidAt = (s: number): Vec3[] => {
    const pose = fixedPose(rigid, s);
    const raised = still < 0 ? 0 : pose[still][0][1] - startPose[still][0][1];
    const place = rigid.faces.map((f, i) => affine(f.paper, pose[i].map(([x, y, z]): Vec3 => [x, y - raised, z])));
    return paper.map((p, v) => place[faceOf[v]](p));
  };

  // Which side of each triangle each point belongs on: as `end` stacks them (as sidesByLayer in frame.ts has it).
  const endAt = rigidAt(1);
  const layer = end.faces_layer ?? end.faces_vertices.map(() => 0);
  const lo = paper.map(() => Infinity);
  const hi = paper.map(() => -Infinity);
  triangles.forEach((t, n) =>
    t.forEach((v) => {
      lo[v] = Math.min(lo[v], layer[parent[n]]);
      hi[v] = Math.max(hi[v], layer[parent[n]]);
    }),
  );
  const up = triangles.map(([a, b, c]) => {
    const [pa, pb, pc] = [endAt[a], endAt[b], endAt[c]];
    return Math.sign((pb[2] - pa[2]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[2] - pa[2]));
  });
  const side = (v: number, n: number) => {
    const at = layer[parent[n]];
    return !up[n] || (lo[v] <= at && hi[v] >= at) ? undefined : up[n] * (lo[v] > at ? 1 : -1);
  };

  // Creases give, seams within faces that stay rigid hold, and seams within faces that bend, bend.
  const flexible = new Set(flex);
  const key = (a: number, b: number) => (a < b ? `${a},${b}` : `${b},${a}`);
  const facesAlong = new Map<string, number[]>();
  triangles.forEach((t, n) => {
    for (let e = 0; e < 3; e++) {
      const k = key(t[e], t[(e + 1) % 3]);
      facesAlong.set(k, [...(facesAlong.get(k) ?? []), parent[n]]);
    }
  });
  const hinges: { edge: [number, number]; compliance: number }[] = [];
  const soft: [number, number][] = [];
  for (const { a, b } of topology(triangles).hinges) {
    const [f, g] = facesAlong.get(key(a, b))!;
    const edge: [number, number] = a < b ? [a, b] : [b, a];
    if (f !== g) hinges.push({ edge, compliance: CREASE_COMPLIANCE });
    else {
      soft.push(edge);
      if (!flexible.has(f)) hinges.push({ edge, compliance: 0 });
    }
  }

  const paths = Array.from({ length: stages }, (_, i) => rigidAt((i + 1) / stages));
  const { frames } = solve({
    points: rigidAt(0),
    sheet: paper,
    triangles,
    guides: paper.map((_, v) => ({ ids: [v], weights: [1], path: paths.map((f) => f[v]) })),
    hinges,
    thickness: LAYER_GAP,
    side,
    stages,
    compliance: { guide: GUIDE_COMPLIANCE },
    edgeContacts: way.edges,
    swept: way.swept,
  });
  const from = end.faces_parent;
  return frames.map((coords, k) => ({
    vertices_coords: coords,
    vertices_paper: paper,
    faces_vertices: triangles,
    ...(k === 0 && { faces_parent: parent.map((f) => from?.[f] ?? f) }),
    ...(end.cuts?.length && { cuts: end.cuts }),
    ...(end.tapes?.length && { tapes: end.tapes }),
    ...(soft.length && { soft }),
  }));
}

/**
 * The faces of paper joined to none that bends, by way of other faces (another sheet not yet folded, say), left whole
 * when meshed: meshed as the rest of the still paper is, the chrysanthemum's five squares waiting to be folded made
 * 2560 of its bottom squash's 4313 triangles, and the model too slow to check (December 2026).
 */
function apart(frame: FoldFrame, flex: number[]): Set<number> {
  const key = (v: number) => frame.vertices_paper[v].map((c) => c.toFixed(9)).join(',');
  const root = frame.faces_vertices.map((_, f) => f);
  const find = (f: number): number => (root[f] === f ? f : (root[f] = find(root[f])));
  // Faces sharing a corner on the sheet count as joined (even cut apart, or meeting only there): so any face left
  // whole is on paper with no bending face anywhere on it, and no neighbour halves an edge it shares.
  const at = new Map<string, number>();
  frame.faces_vertices.forEach((face, f) =>
    face.forEach((v) => {
      const k = key(v);
      const g = at.get(k);
      if (g === undefined) return at.set(k, f);
      const [a, b] = [find(f), find(g)];
      if (a !== b) root[Math.max(a, b)] = Math.min(a, b);
    }),
  );
  const bending = new Set(flex.map(find));
  return new Set(frame.faces_vertices.flatMap((_, f) => (bending.has(find(f)) ? [] : [f])));
}

const dist = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const centre = (f: Vec3[]): Vec2 => [f.reduce((a, q) => a + q[0], 0) / f.length, f.reduce((a, q) => a + q[2], 0) / f.length];

/** A face's placing: points on the sheet to where they are, through three of its corners as far apart as any. */
function affine(from: Vec2[], to: Vec3[]): (p: Vec2) => Vec3 {
  let best = [0, 1, 2];
  let most = 0;
  for (let a = 0; a < from.length; a++)
    for (let b = a + 1; b < from.length; b++)
      for (let c = b + 1; c < from.length; c++) {
        const s = Math.abs((from[b][0] - from[a][0]) * (from[c][1] - from[a][1]) - (from[b][1] - from[a][1]) * (from[c][0] - from[a][0]));
        if (s > most) [most, best] = [s, [a, b, c]];
      }
  const [A, B, C] = best.map((i) => from[i]);
  const [a, b, c] = best.map((i) => to[i]);
  const det = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
  return (p) => {
    const u = ((p[0] - A[0]) * (C[1] - A[1]) - (p[1] - A[1]) * (C[0] - A[0])) / det;
    const w = ((B[0] - A[0]) * (p[1] - A[1]) - (B[1] - A[1]) * (p[0] - A[0])) / det;
    return [0, 1, 2].map((i) => a[i] + u * (b[i] - a[i]) + w * (c[i] - a[i])) as Vec3;
  };
}
