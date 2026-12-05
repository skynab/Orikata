import { FoldError, toFlat } from './fold';
import { facePositions } from './frames';
import { add, cross, dot, normal, normalize, scale, sub } from './geometry3d';
import { settle } from './settle';
import { shape, type Bend } from './shape';
import type { FoldFrame, Vec2, Vec3 } from './types';

/**
 * Putting folded units together in 3D, as a cube's six faces or a kusudama's flowers. Each piece (a unit,
 * usually: the faces `only` picks, by their corners on the sheet) can be bent along lines first, as `shape`
 * bends paper (a flap opened square), and then picked up and set down anywhere, turned any way: `pose` takes
 * the point `from` on the table to `to`, the table's +x to `x` and its up to `up`. Everything is worked out
 * from the paper's last flat state, so a later step can move a piece again or add more. A face goes with the
 * last piece that picks it; faces no piece picks stay as they lie. Nothing can be folded afterwards.
 *
 * After a pose that isn't flat (a pop-up), pieces can still be picked up and set down, but not bent: a sheet left
 * flat beside a popped one, say, set on top of it.
 */
export interface Piece {
  only: (paper: Vec2[]) => boolean;
  bends?: Bend[];
  pose?: Pose;
}

export interface Pose {
  from: Vec2;
  to: Vec3;
  x: Vec3;
  up: Vec3;
}

/**
 * `settled`: the flat state was pressed flat first (`settle`), so its faces start from those heights, each part only
 * as thick as the paper there, rather than stacked by layer. A piece bent then is turned from where its paper lies
 * pressed (a rainbow chain's links, each bent across its middle to curl the chain round into a ring).
 */
export function assemble(base: FoldFrame, pieces: Piece[], { settled = false } = {}): FoldFrame {
  const flat = base.vertices_coords.every((p) => Math.abs(p[1]) <= 1e-6);
  if (flat || settled || pieces.some((p) => p.bends?.length)) toFlat(base);
  const pieceOf = (paper: Vec2[]) => pieces.findLastIndex((p) => p.only(paper));
  // Each piece's bends turn only the faces it has, so a piece placed again later isn't bent by its old bends.
  const held = new Set(base.faces_vertices.map((face) => pieceOf(face.map((v) => base.vertices_paper[v]))));
  const bends = pieces.flatMap((p, i) =>
    held.has(i) ? (p.bends ?? []).map((b): Bend => ({ ...b, only: (paper) => pieceOf(paper) === i && (!b.only || b.only(paper)) })) : [],
  );
  const pressed = settled ? settle(base) : null;
  const shaped = bends.length ? shape(base, bends, pressed ? { lying: lyingOf(base, pressed) } : {}) : base;
  const placed = facePositions(pressed && !bends.length ? pressed : shaped);
  const moves = pieces.map((p) => p.pose && rigidMove(p.pose));

  // Faces meeting at the same point of the sheet in the same place share a vertex, which keeps files small.
  const vertices_paper: Vec2[] = [];
  const vertices_coords: Vec3[] = [];
  const index = new Map<string, number>();
  const faces_vertices = shaped.faces_vertices.map((face, f) => {
    const paper = face.map((v) => shaped.vertices_paper[v]);
    const move = moves[pieceOf(paper)];
    return placed[f].map((p, k) => {
      const q = move ? move(p) : p;
      const key = [...paper[k], ...q].map((c) => Math.round(c * 1e8)).join(',');
      let v = index.get(key);
      if (v === undefined) {
        v = vertices_paper.push(paper[k]) - 1;
        vertices_coords.push(q);
        index.set(key, v);
      }
      return v;
    });
  });
  return {
    vertices_paper,
    vertices_coords,
    faces_vertices,
    // Shaping cuts faces along the bends, each piece keeping its face of the flat state as its parent.
    faces_parent: bends.length && shaped.faces_parent ? shaped.faces_parent : shaped.faces_vertices.map((_, f) => f),
  };
}

/**
 * Where a point of the table on each face of `base` lies once pressed flat (`pressed`, as settle.ts makes it): each
 * face is put down rigidly there, so it's moved as the face was, from its corners.
 */
function lyingOf(base: FoldFrame, pressed: FoldFrame): (face: number, at: Vec2) => Vec3 {
  const flat = toFlat(base);
  const moves = facePositions(pressed).map((to, f) => {
    const from = flat[f].world.map(([x, z]): Vec3 => [x, 0, z]);
    // A frame on each: along its first edge, across it, and its way up, the same way round on both.
    const frameOf = (pts: Vec3[]) => {
      const n = normal(pts);
      const u = sub(pts[1], pts[0]);
      const along = normalize(sub(u, scale(n, dot(u, n))));
      return { o: pts[0], along, across: cross(n, along), n };
    };
    return [frameOf(from), frameOf(to)] as const;
  });
  return (f, [x, z]) => {
    const [a, b] = moves[f];
    const d = sub([x, 0, z], a.o);
    const [s, t, h] = [dot(d, a.along), dot(d, a.across), dot(d, a.n)];
    return [0, 1, 2].map((i) => b.o[i] + s * b.along[i] + t * b.across[i] + h * b.n[i]) as Vec3;
  };
}

/** The rigid move a pose makes: `from` (on the table) to `to`, the table's +x along `x` and its up along `up`. */
function rigidMove({ from, to, x, up }: Pose): (p: Vec3) => Vec3 {
  const unit = (v: Vec3): Vec3 => {
    const len = Math.hypot(...v);
    if (len < 1e-12) throw new FoldError('poseZero');
    return v.map((c) => c / len) as Vec3;
  };
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  // Up as given; x made square to it; z completing them (x × y = z, as on the table).
  const ey = unit(up);
  const dot = x[0] * ey[0] + x[1] * ey[1] + x[2] * ey[2];
  const ex = unit([x[0] - dot * ey[0], x[1] - dot * ey[1], x[2] - dot * ey[2]]);
  const ez = cross(ex, ey);
  return ([px, py, pz]) => {
    const [dx, dy, dz] = [px - from[0], py, pz - from[1]];
    return [0, 1, 2].map((i) => to[i] + ex[i] * dx + ey[i] * dy + ez[i] * dz) as Vec3;
  };
}

/**
 * The frames a run of pieces passes through as it curls into place, as a chain curls round into a ring (`curl`): at
 * `frames` − 1 points along the way, each piece bent that far of the way (its bends' angles scaled), and set down
 * where the piece before it in the chain has got to, turned and moved that far of the way from it towards where it
 * ends up beside it. So the chain bends evenly along its length, each link keeping its neighbours where they hold it,
 * rather than every link flying to its place on its own: that way the links went through each other by 45 layers
 * and the joins between them tore (the rainbow chain, December 2026). The first piece makes its own way there.
 */
export function curling(base: FoldFrame, pieces: Piece[], { settled = false } = {}, frames = 8): FoldFrame[] {
  const posed = pieces.flatMap((p, i) => (p.pose ? [i] : []));
  const ends = posed.map((i) => poseMatrix(pieces[i].pose!));
  return Array.from({ length: frames - 1 }, (_, j) => {
    const s = (j + 1) / frames;
    const now: Transform[] = [];
    posed.forEach((_, n) => {
      now.push(n ? compose(now[n - 1], screw(compose(invert(ends[n - 1]), ends[n]), s)) : screw(ends[0], s));
    });
    const at = pieces.map((p, i): Piece => {
      const n = posed.indexOf(i);
      const bends = p.bends?.map((b) => ({ ...b, angle: b.angle * s }));
      if (n < 0) return { ...p, ...(bends && { bends }) };
      const { from } = p.pose!;
      const m = now[n];
      return { ...p, ...(bends && { bends }), pose: { from, to: apply(m, [from[0], 0, from[1]]), x: turnBy(m, [1, 0, 0]), up: turnBy(m, [0, 1, 0]) } };
    });
    return assemble(base, at, { settled });
  });
}

/** A rigid move: each point p goes to r·p + t, r a rotation (its columns where x, y and z go). */
interface Transform {
  r: [Vec3, Vec3, Vec3];
  t: Vec3;
}

const turnBy = ({ r }: Transform, v: Vec3): Vec3 => [0, 1, 2].map((i) => r[0][i] * v[0] + r[1][i] * v[1] + r[2][i] * v[2]) as Vec3;
const apply = (m: Transform, p: Vec3): Vec3 => turnBy(m, p).map((c, i) => c + m.t[i]) as Vec3;
const compose = (a: Transform, b: Transform): Transform => ({ r: b.r.map((c) => turnBy(a, c)) as Transform['r'], t: apply(a, b.t) });
function invert({ r, t }: Transform): Transform {
  // The rotation's inverse is its transpose: its rows become the columns.
  const rows: Transform['r'] = [0, 1, 2].map((i) => [r[0][i], r[1][i], r[2][i]]) as Transform['r'];
  const back: Transform = { r: rows, t: [0, 0, 0] };
  return { r: rows, t: scale(turnBy(back, t), -1) };
}

/** Where a pose takes the table: as `rigidMove` does. */
function poseMatrix({ from, to, x, up }: Pose): Transform {
  const ey = normalize(up);
  const ex = normalize(sub(x, scale(ey, dot(x, ey))));
  const ez = cross(ex, ey);
  const m: Transform = { r: [ex, ey, ez], t: [0, 0, 0] };
  return { ...m, t: sub(to, turnBy(m, [from[0], 0, from[1]])) };
}

/**
 * The move `s` of the way (0–1) along a rigid move made as a screw: turning steadily about one line while sliding
 * along it. A turn by θ about the unit axis a, through the point c square to it, then a slide d along a.
 */
function screw(m: Transform, s: number): Transform {
  const [ex, ey, ez] = m.r;
  // The turn's angle and axis, from the rotation's trace and its skew part.
  const trace = ex[0] + ey[1] + ez[2];
  const theta = Math.acos(Math.max(-1, Math.min(1, (trace - 1) / 2)));
  if (theta < 1e-9) return { r: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], t: scale(m.t, s) };
  const skew: Vec3 = [ey[2] - ez[1], ez[0] - ex[2], ex[1] - ey[0]];
  const a = normalize(Math.hypot(...skew) > 1e-9 ? skew : halfTurnAxis(m));
  const d = dot(m.t, a);
  const across = sub(m.t, scale(a, d));
  // The point on the axis nearest the origin: (I − R) c = across, for c square to a.
  const c = scale(add(across, scale(cross(a, across), 1 / Math.tan(theta / 2))), 0.5);
  const turned = rotation(a, s * theta);
  const rc = turnBy({ r: turned, t: [0, 0, 0] }, c);
  return { r: turned, t: add(sub(c, rc), scale(a, s * d)) };
}

/** A half turn's axis, where the rotation's skew part vanishes: the column of R + I that's longest. */
function halfTurnAxis({ r }: Transform): Vec3 {
  const cols = r.map((c, i) => c.map((x, j) => x + (i === j ? 1 : 0)) as Vec3);
  return cols.reduce((best, c) => (Math.hypot(...c) > Math.hypot(...best) ? c : best));
}

/** The rotation by `angle` about the unit axis a (Rodrigues), as its columns. */
function rotation(a: Vec3, angle: number): Transform['r'] {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const col = (e: Vec3): Vec3 => add(add(scale(e, c), scale(cross(a, e), s)), scale(a, dot(a, e) * (1 - c)));
  return [col([1, 0, 0]), col([0, 1, 0]), col([0, 0, 1])];
}

