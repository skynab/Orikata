import { paper, Recipe, table } from '../../fold/recipe';
import type { FoldFrame, Vec2, Vec3 } from '../../fold/types';

/**
 * How steeply the creases along the pockets' diagonals rise as it pops open, in degrees. With the pockets turned out
 * after, the beaks stand tall at this angle, as a real one's do: steeper (60°, 72°), they spread lower and flatter;
 * gentler (48°), they lean out like a crown.
 */
export const STEEP = 54;

/**
 * The fortune teller (cootie catcher): two rounds of folding the corners to the centre, folded in half both ways,
 * then popped open with the four square pockets underneath, as it's held, and the pockets turned out round the
 * fingers and thumbs pushed into them, each pocket's inner corner coming right out to the bottom of its point.
 */
export function fortuneTeller() {
  const centre = table(0, 0);
  const corner = (u: number, v: number, title: string, text?: string) => (r: Recipe) => r.onto(paper(u, v), centre, { title, text });

  let r = new Recipe({ id: 'fortune-teller', title: 'Fortune teller', card: 'finished', sheet: { size: [1, 1], front: '#f6f3ec', back: '#e0a526' } })
    .crease(paper(-0.5, -0.5), paper(0.5, 0.5), { title: 'Fold in half diagonally', text: 'White side up. Bring one corner to the opposite corner.' })
    .crease(paper(0.5, -0.5), paper(-0.5, 0.5), { title: 'Fold the other diagonal', text: 'The two creases cross at the centre.' });

  for (const step of [
    corner(-0.5, -0.5, 'Fold a corner to the centre', 'Bring the top-left corner to where the creases cross.'),
    corner(0.5, -0.5, 'Fold the next corner in', 'And the top right corner.'),
    corner(0.5, 0.5, 'And the next', 'And the bottom right corner.'),
    corner(-0.5, 0.5, 'And the last one', 'You now have a smaller square.'),
  ]) r = step(r);

  r = r.turnOver('Flip it over, so the folded flaps are underneath.');

  // The corners of the smaller square are the middles of the sheet's edges.
  for (const step of [
    corner(0, -0.5, 'Fold the corners in again', 'Bring each corner of the new square to the centre.'),
    // Turned over, the sheet's right edge is on the left.
    corner(0.5, 0, 'Fold the left corner in', 'And the left corner.'),
    corner(0, 0.5, 'Fold the bottom corner in', 'And the bottom corner.'),
    corner(-0.5, 0, 'Last corner', 'Write numbers on the small triangles, and fortunes under them.'),
  ]) r = step(r);

  // The four square pockets are underneath now: the sheet's corners, each a small square folded onto the middle
  // first. Popped open as they lie, they're on the outside of the beaks and open downwards, as it's held; turned
  // over first (as until December 2026), they'd be inside, opening upwards, the triangles' tips underneath instead.
  r = r
    // The finished square runs from −¼ to ¼ each way.
    .crease(table(-0.25, 0), table(0.25, 0), { title: 'Fold in half', text: 'Crease firmly through all the layers.' })
    .crease(table(0, -0.25), table(0, 0.25), { title: 'Fold in half the other way', text: 'Crease this way too.' })
    .popUp(
      { title: 'Pop it open', text: 'Hold it with the four square pockets underneath. Push them up and together with your fingers and thumbs, and it pops open.' },
      centre,
      popped((STEEP * Math.PI) / 180),
      // Rising steadily from flat, so the paper opens as one rather than each piece swinging its own way.
      [1, 2, 3, 4, 5].map((k) => popped(((STEEP * Math.PI) / 180) * (k / 6))),
    );
  return r
    .bend(
      {
        title: 'Open the pockets',
        text: 'Push a finger or thumb up into each pocket from underneath, so its inner corner comes right out to the bottom of the point and the pocket turns out round it. It’s ready to play!',
      },
      // Only the pockets move; the rest holds its shape. They crumple a little on the way, as paper does turning
      // inside out, and are exact again at the end. Paper never passes through paper, and the fortune teller settles
      // onto the corners turned out beneath it.
      { flex: pocket, anchor: [0.12, 0.05], goals: turned(r.current), crumple: POCKETS, hold: true, swept: true, free: true, stages: STAGES },
    )
    .build();
}

const STAGES = 12;
/** A pocket: a corner square of the sheet, a quarter of its side across. */
const pocket = ([u, v]: Vec2) => Math.abs(u) > 0.25 && Math.abs(v) > 0.25;
const SIDES = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const POCKETS: Vec2[][] = SIDES.map(([su, sv]) => [[0.25 * su, 0.25 * sv], [0.5 * su, 0.25 * sv], [0.5 * su, 0.5 * sv], [0.25 * su, 0.5 * sv]]);

/**
 * Guides turning each pocket right out about the two edges it's folded round, as a finger pushed into it does: every
 * point of it to its mirror image in the plane of those edges. Popped, the pocket lies against the paper inside it
 * (the middle of the sheet), its inner corner at the bottom middle; turned out, it's that paper's mirror image, so each
 * point is a closed shell round a finger, the pocket's corner at the bottom outside. Both are rigid, but the way
 * between isn't: turned each about its own edge, a pocket's halves part by 0.07 halfway, so the pocket crumples
 * a little on the way (straight there, it's drawn into the plane of its edges halfway) and is exact again at the end.
 */
function turned(frame: FoldFrame) {
  const faces = frame.faces_vertices.map((f) => ({ paper: f.map((v) => frame.vertices_paper[v]), world: f.map((v) => frame.vertices_coords[v]) }));
  const steps = 8;
  return SIDES.flatMap(([su, sv]) => {
    const [a, b, tip] = [placeIn(faces, [0.25 * su, 0.5 * sv]), placeIn(faces, [0.5 * su, 0.25 * sv]), placeIn(faces, [0.25 * su, 0.25 * sv])];
    const across: Vec3 = [
      (b[1] - a[1]) * (tip[2] - a[2]) - (b[2] - a[2]) * (tip[1] - a[1]),
      (b[2] - a[2]) * (tip[0] - a[0]) - (b[0] - a[0]) * (tip[2] - a[2]),
      (b[0] - a[0]) * (tip[1] - a[1]) - (b[1] - a[1]) * (tip[0] - a[0]),
    ];
    const n = across.map((x) => x / Math.hypot(...across)) as Vec3;
    const mirror = (q: Vec3): Vec3 => {
      const d = 2 * ((q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1] + (q[2] - a[2]) * n[2]);
      return [q[0] - d * n[0], q[1] - d * n[1], q[2] - d * n[2]];
    };
    // A grid over the pocket, but for its edges along its folds, which are held.
    return Array.from({ length: steps * steps }, (_, k) => {
      const at: Vec2 = [su * (0.25 + (0.25 * (1 + (k % steps))) / steps), sv * (0.25 + (0.25 * (1 + Math.floor(k / steps))) / steps)];
      // Straight there: a path of its end alone is followed evenly over the stages.
      return { guide: { paper: at }, path: [mirror(placeIn(faces, at))] };
    });
  });
}

/** Where a point of a pocket is in 3D, on the pocket's own face (its corner, a tip, is shared with other layers). */
function placeIn(faces: { paper: Vec2[]; world: Vec3[] }[], p: Vec2): Vec3 {
  const [su, sv] = [Math.sign(p[0]), Math.sign(p[1])];
  for (const f of faces) {
    const c = f.paper.reduce((a, q) => [a[0] + q[0] / f.paper.length, a[1] + q[1] / f.paper.length], [0, 0]);
    if (!(c[0] * su > 0.25 && c[1] * sv > 0.25)) continue;
    for (let k = 1; k + 1 < f.paper.length; k++) {
      const [a, b, d] = [f.paper[0], f.paper[k], f.paper[k + 1]];
      const det = (b[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (b[1] - a[1]);
      const s = ((p[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (p[1] - a[1])) / det;
      const t = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / det;
      if (s < -1e-9 || t < -1e-9 || s + t > 1 + 1e-9) continue;
      const [A, B, C] = [f.world[0], f.world[k], f.world[k + 1]];
      return [0, 1, 2].map((i) => A[i] + s * (B[i] - A[i]) + t * (C[i] - A[i])) as Vec3;
    }
  }
  throw new Error(`fortune-teller: no pocket at (${p.join(', ')}).`);
}

/**
 * The fortune teller opened for play: from the centre, creases along the pockets' diagonals rise to the four
 * points by `steep`, and the creases between pockets rise less, just enough that no paper stretches.
 */
function popped(steep: number) {
  // Neighbouring creases are 45° apart on the paper, and must stay so: a·cos(e) + b·sin(e) = cos 45°.
  const a = Math.cos(steep) * Math.SQRT1_2;
  const b = Math.sin(steep);
  const gentle = Math.atan2(b, a) - Math.acos(Math.SQRT1_2 / Math.hypot(a, b));
  return Array.from({ length: 8 }, (_, k) => ({ azimuth: (k * Math.PI) / 4, elevation: k % 2 ? steep : gentle }));
}
