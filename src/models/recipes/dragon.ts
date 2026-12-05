import { toFlat } from '../../fold/fold';
import { lineThrough, sideOf } from '../../fold/geometry2d';
import { inside } from '../../fold/select';
import { paper, Recipe, table, type ShapeBend } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { birdBase } from './bird-base';

/**
 * A dragon from one square, Orikata's own: the traditional bird base, its lower points narrowed as the crane's are,
 * then turned with outside reverse folds (wrapped round the body, as the hummingbird's are) into a neck rising
 * forwards and a long tail behind. The neck's top is turned out again to stand straight up, and its tip pushed in
 * between its layers for the head, pointing forwards and down: an S. The head's tip is folded back inside it at the
 * nose, so the last of the neck's point sticks out behind the head, sweeping back: the horn. The tail's end is
 * crimped up. The wings are the bird base's upper flaps, spread out sideways in 3D and rippled into ribs, and the
 * dragon rests on its belly and tail. An eye is drawn on each side of the head.
 *
 * Until December 2026 it was three squares: the horns and the legs were little kites set on in the body's middle
 * plane, as the kaiju's parts are. The horns now come from the head's tip; the bird base has no points left for legs.
 *
 * The neck and tail turn with outside reverse folds rather than inside ones: tucked between the layers, rigid paper
 * passes through the stack as the point turns (the tail 8.7 layers), over `GRAZE` (src/models/known-clipping.ts).
 * The head is the other way round: wrapped round the upright top of the neck, it swings through the neck's inner
 * layers (14 layers), tucked in it passes nothing. Steeper than 60° the neck's root runs into the wings once they
 * spread (9 layers), so the S rises at 50° and stands up from there; turned past upright, its top won't fold flat.
 */
export const NECK_UP = 50;
/** The upper neck: how far down from the tip it turns, and how far above level it then points. */
export const UPPER = 0.22;
/** How far down from the tip the head turns, and how far from there its tip folds back (the nose). */
export const HEAD = 0.18;
export const NOSE = 0.07;
export const UPPER_UP = 90;
/** How far from where the head's crease starts the paper it creases may cross it: the neck's width there, and more. */
export const REACH = 0.1;
/**
 * How far above level the tail points as folded. The dragon rests on its belly and the underside of its tail's root,
 * which tips it forwards (12.5° at this angle); raised 10°, the tail stands up behind and the neck stays high. Sloping
 * 9° down, as it was when the dragon stood on legs, it tipped forwards 20°, the head down by the body's middle.
 */
export const TAIL_UP = 10;
export const HEAD_DOWN = 20;
export const NECK_ROOT = 0.5;
export const TAIL_ROOT = 0.5;
export const SPREAD = 70;
export const RIPPLES = 5;
export const RIPPLE_DEG = 24;
/** The eyes' size. */
export const EYE_SIZE = 0.005;

const deg = (a: number) => (a * Math.PI) / 180;
/** Where a point turns to: `angle` degrees above level, `dir` −1 forwards (left), +1 back (right). */
const dirOf = (angle: number, dir: 1 | -1): Vec2 => [dir * Math.cos(deg(angle)), -Math.sin(deg(angle))];
const plus = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
const minus = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] - k * b[0], a[1] - k * b[1]];
const turn = (d: Vec2, a: number): Vec2 => [d[0] * Math.cos(deg(a)) - d[1] * Math.sin(deg(a)), d[0] * Math.sin(deg(a)) + d[1] * Math.cos(deg(a))];
/**
 * The edge of the outline of `faces` (as the table has them, z down) that a shape resting on a table along it would sit
 * on, standing up with z downwards: the edge of the lower side of its convex hull under its centre of area. Left end first.
 */
function restingEdge(faces: Vec2[][]): [Vec2, Vec2] {
  let [area, mid] = [0, 0];
  for (const f of faces) {
    const w = Math.abs(f.reduce((s, p, i) => s + p[0] * f[(i + 1) % f.length][1] - f[(i + 1) % f.length][0] * p[1], 0));
    [area, mid] = [area + w, mid + w * centreOfArea(f)[0]];
  }
  mid /= area;
  // The lower hull (largest z), left to right: a monotone chain.
  const points = faces.flat().sort((p, q) => p[0] - q[0] || q[1] - p[1]);
  const hull: Vec2[] = [];
  for (const p of points) {
    while (hull.length > 1) {
      const [o, m] = [hull[hull.length - 2], hull[hull.length - 1]];
      if ((m[0] - o[0]) * (p[1] - o[1]) - (m[1] - o[1]) * (p[0] - o[0]) < 0) break;
      hull.pop();
    }
    hull.push(p);
  }
  for (let i = 0; i + 1 < hull.length; i++) if (hull[i][0] <= mid && mid <= hull[i + 1][0]) return [hull[i], hull[i + 1]];
  throw new Error('No edge of the outline under its middle.');
}

/** A face's centre of area. */
function centreOfArea(face: Vec2[]): Vec2 {
  let [area, cx, cz] = [0, 0, 0];
  face.forEach((p, i) => {
    const q = face[(i + 1) % face.length];
    const w = p[0] * q[1] - q[0] * p[1];
    [area, cx, cz] = [area + w, cx + (p[0] + q[0]) * w, cz + (p[1] + q[1]) * w];
  });
  return [cx / (3 * area), cz / (3 * area)];
}

export function dragon() {
  const r = new Recipe({
    id: 'dragon',
    title: 'Dragon',
    // Its card shows it finished, its wings spread.
    card: 'finished',
    cardTurn: -30,
    sheet: { size: [1, 1], front: '#2f8f5b', back: '#d8ecb8' },
  });
  const { T, K, K2, side, up, front, back, innerFront, innerBack } = birdBase(r);

  const reach = Math.hypot(side, 0.5);
  const narrow = (half: (c: Vec2) => boolean) =>
    r
      .onto(table(...K), table(...up(reach)), {
        title: 'Fold the left edge to the centre',
        text: 'Fold the lower left edge of the front layers to the centre line, making the bottom point narrower.',
        only: half,
      })
      .onto(table(...K2), table(...up(reach)), { title: 'Fold the right edge to the centre', text: 'Match it on the right.', only: half });
  narrow((c) => back(c) || innerBack(c));
  r.turnOver('Turn the paper over.');
  narrow((c) => front(c) || innerFront(c));

  // The lower points: the left one (the sheet's quarter u > 0, v > 0) the neck, the right one the tail. Each turns
  // along the line bisecting straight down and where it ends up pointing.
  const neckPaper = ([u, v]: Vec2) => u > 0 && v > 0;
  const tailPaper = ([u, v]: Vec2) => u < 0 && v < 0;
  const neckRoot = up(NECK_ROOT);
  const neckDir = dirOf(NECK_UP, -1);
  r.collapse(
    {
      title: 'Outside-reverse-fold the neck',
      text: 'Open the left point a little and wrap it round the outside of the body, so it points up and forwards. This is the neck.',
      kind: 'reverse',
    },
    [{ through: [table(...neckRoot), table(...plus(neckRoot, plus([0, 1], neckDir)))], kind: 'outside', only: neckPaper }],
    paper(-0.3, 0.3),
  );
  const tailRoot = up(TAIL_ROOT);
  const tailDir = dirOf(TAIL_UP, 1);
  r.collapse(
    {
      title: 'Outside-reverse-fold the tail',
      text: 'Wrap the right point round the outside the same way, so it points back and a little up. This is the tail.',
      kind: 'reverse',
    },
    [{ through: [table(...tailRoot), table(...plus(tailRoot, plus([0, 1], tailDir)))], kind: 'outside', only: tailPaper }],
    paper(-0.3, 0.3),
  );

  // The faces of `part` past a crease from `a` to `b`, on the side `towards` is, as patches of the sheet: a compound
  // fold creases where the pieces it cuts on both sides of the line pass the test. Only faces crossing the line
  // within `reach` of `a`, or lying wholly past it no further from `towards`, so the line, carried on, creases
  // nothing else. (A circle round the tip on the sheet misses the neck's long faces, which run from the tip nearly
  // to the body.)
  const beyond = (part: (c: Vec2) => boolean, a: Vec2, b: Vec2, towards: Vec2, reach: number) => {
    const line = lineThrough(a, b);
    const sense = Math.sign(sideOf(line, towards));
    const far = Math.hypot(towards[0] - a[0], towards[1] - a[1]) + reach;
    const patches = toFlat(r.current)
      .filter((f) => part([f.paper.reduce((t, p) => t + p[0], 0) / f.paper.length, f.paper.reduce((t, p) => t + p[1], 0) / f.paper.length]))
      .filter((f) => {
        const s = f.world.map((p) => sense * sideOf(line, p));
        if (s.every((v) => v > 1e-7)) return f.world.every((p) => Math.hypot(p[0] - towards[0], p[1] - towards[1]) < far);
        // Where its edges cross the line.
        return f.world.some((p, k) => {
          const q = f.world[(k + 1) % f.world.length];
          const [sp, sq] = [s[k], s[(k + 1) % s.length]];
          if ((sp > 1e-7) === (sq > 1e-7)) return false;
          const t = sp / (sp - sq);
          return Math.hypot(p[0] + t * (q[0] - p[0]) - a[0], p[1] + t * (q[1] - p[1]) - a[1]) < reach;
        });
      })
      .map((f) => f.paper);
    return (c: Vec2) => patches.some((poly) => inside(poly, c));
  };

  // The upper neck turned out to stand straight up, for an S: the neck's paper reaching past its crease folds (all of
  // it: kept to near the neck, some of its layers wouldn't crease and it can't fold flat).
  const neckTop = r.where(paper(0.5, 0.5));
  const upperRoot = minus(neckTop, neckDir, UPPER);
  const upperDir = dirOf(UPPER_UP, -1);
  const upperLine = plus(upperRoot, plus(neckDir, upperDir));
  r.collapse(
    {
      title: 'Outside-reverse-fold the upper neck',
      text: 'Wrap the top of the neck round the outside the same way, so it stands straight up.',
      kind: 'reverse',
    },
    [{ through: [table(...upperRoot), table(...upperLine)], kind: 'outside', only: beyond(neckPaper, upperRoot, upperLine, neckTop, Infinity) }],
    // Held by the neck just below the crease: the body can lie on either side of the line, carried on.
    r.sheetAt(minus(upperRoot, neckDir, 0.03), neckPaper),
  );

  // The head: the neck's tip pushed in between its layers, forwards and down. Only the paper near the tip creases.
  const tip = r.where(paper(0.5, 0.5));
  const headRoot = minus(tip, upperDir, HEAD);
  const headLine = plus(headRoot, plus(upperDir, dirOf(-HEAD_DOWN, -1)));
  r.collapse(
    { title: 'Make the head', text: 'Push the tip of the neck forward between its layers, for the head.', kind: 'reverse' },
    [{ through: [table(...headRoot), table(...headLine)], kind: 'inside', only: beyond(neckPaper, headRoot, headLine, tip, REACH) }],
    paper(-0.3, 0.3),
  );

  // The horn: the head's tip folded back in between its layers at the nose, so it lies back along the head and sticks
  // out behind it. Tucked in, it passes nothing; wrapped round the outside, it grazes 11 layers.
  const headDir = dirOf(-HEAD_DOWN, -1);
  const nose = plus(headRoot, [headDir[0] * NOSE, headDir[1] * NOSE]);
  const noseLine: Vec2 = [-headDir[1], headDir[0]];
  r.collapse(
    { title: 'Make the horn', text: 'Push the tip of the head back in between its layers at the nose, so it sticks out behind the head: the horn.', kind: 'reverse' },
    [{ through: [table(...nose), table(...plus(nose, noseLine))], kind: 'inside', only: beyond(neckPaper, nose, plus(nose, noseLine), r.where(paper(0.5, 0.5)), REACH) }],
    paper(-0.3, 0.3),
  );

  // The tail's end crimped up: two reverse folds side by side.
  const end = r.where(paper(-0.5, -0.5));
  const across: Vec2 = [-tailDir[1], tailDir[0]];
  const c1 = minus(end, tailDir, 0.2);
  const c2 = minus(end, tailDir, 0.15);
  r.collapse(
    { title: 'Crimp the tail', text: 'Pinch a little zigzag into the end of the tail, through all its layers, so the tip kicks up.', kind: 'reverse' },
    [
      { through: [table(...c1), table(...plus(c1, turn(across, 10)))], kind: 'inside', only: tailPaper },
      { through: [table(...c2), table(...plus(c2, turn(across, -10)))], kind: 'outside', only: tailPaper },
    ],
    paper(-0.3, 0.3),
  );

  // An eye on each side of the head: in the middle of the head's top face (its centre of area), found just below the
  // head's top edge (the line it turned out along), halfway from where it turns to the nose.
  const onHead = minus(plus(headRoot, [headDir[0] * NOSE * 0.5, headDir[1] * NOSE * 0.5]), noseLine, 0.004);
  const headFace = toFlat(r.current)
    .filter((f) => inside(f.world, onHead))
    .sort((a, b) => b.layer - a.layer)[0].world as Vec2[];
  const eye = centreOfArea(headFace);
  const ring = ([x, z]: Vec2): Vec2[] => Array.from({ length: 12 }, (_, i) => [x + EYE_SIZE * Math.cos((i * Math.PI) / 6), z + EYE_SIZE * Math.sin((i * Math.PI) / 6)]);
  const eyePaper = r.sheetAt(eye);
  r.draw({ title: 'Draw an eye', text: 'Draw a fierce eye on the head.' }, [{ fill: ring(eye) }]);
  r.move({ title: 'Turn the dragon over', text: 'Turn the dragon over, left to right.' }, () => true, { flip: true });
  r.draw({ title: 'Draw the other eye', text: 'And an eye on this side.' }, [{ fill: ring(r.where(eyePaper)) }]);
  r.move({ title: 'Turn it back', text: 'Turn the dragon back over.' }, () => true, { flip: true });

  // The wings are the front and back flaps, standing up from the body: spread opposite ways, out to the sides,
  // from just above the body.
  const faces = toFlat(r.current);
  const top = faces.flatMap((f) => f.world).reduce((m, p) => (p[1] < m[1] ? p : m));
  const hinge = T[1] - 0.01;
  // Each wing rippled across into ribs, as a fan: bends parallel to the hinge, alternating, the first half as much
  // so the zigzag is centred on the spread.
  const wingTop = top[1];
  const ripples = (only: (c: Vec2) => boolean, sense: 1 | -1): ShapeBend[] =>
    Array.from({ length: RIPPLES - 1 }, (_, i) => {
      const at = hinge + ((i + 1) * (wingTop - hinge)) / RIPPLES;
      const d = i === 0 ? RIPPLE_DEG / 2 : i % 2 ? -RIPPLE_DEG : RIPPLE_DEG;
      return { through: [table(-2, at), table(2, at)], moving: table(top[0], wingTop - 0.01), degrees: sense * d, only };
    });
  const wings: ShapeBend[] = [
    { through: [table(-2, hinge), table(2, hinge)], moving: table(top[0], hinge - 0.1), degrees: SPREAD, only: front },
    { through: [table(-2, hinge), table(2, hinge)], moving: table(top[0], hinge - 0.1), degrees: -SPREAD, only: back },
    ...ripples(front, 1),
    ...ripples(back, -1),
  ];

  // Resting on the table, stood up in the body's plane (the table's x along, its z down) and tipped to sit on the two
  // lowest points either side of its middle, as it would settle: the edge of its outline under its middle, level.
  const [a, b] = restingEdge(faces.map((f) => f.world as Vec2[]));
  const lean = Math.atan2(b[1] - a[1], b[0] - a[0]);
  return r
    .assemble({ title: 'Spread the wings', text: 'Open the wings out to the sides, and set the dragon down on its belly and tail. Done!' }, [
      { only: () => true, bends: wings, pose: { from: table(...a), to: [0, 0.002, 0], x: [Math.cos(lean), Math.sin(lean), 0], up: [0, 0, 1] } },
    ])
    .build();
}
