import { toFlat } from '../../fold/fold';
import { paper, Recipe, table } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { horseBody } from './horse';

/** How far up the neck from its tip the head turns out, and how far below level it points once standing (degrees). */
export const POLL = 0.3;
export const HEAD_DOWN = 25;
/** How far from the poll the head's tip folds back (the nose), and how far back from there it turns up (the forehead). */
export const NOSE = 0.1;
export const FOREHEAD = 0.05;
/** How far above level the horn points, forwards, once standing. */
export const HORN_UP = 60;
/** The pen colour for the horn, and the eye's size. */
const GOLD = '#e2b23c';
const EYE_SIZE = 0.009;

const rad = (a: number) => (a * Math.PI) / 180;
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + k * b[0], a[1] + k * b[1]];

/**
 * A unicorn from one square, Orikata's own, with the look of OrigamiOK's (Imai Yudai's) but folded another way: the
 * traditional horse's body (`horseBody`, after origami.me/horse), with its tail and head turned out round the
 * outside, and a horn from the head's own tip.
 *
 * The tail and head wrap round the outside rather than tucking in between the flap's layers as the horse's do:
 * tucked, rigid paper passes through the stack as the point swings in (the horse's tail and head, 11 layers, over
 * `GRAZE`); wrapped round, it passes nothing. The head is the neck's tip turned out forwards, `POLL` from the tip. Its
 * tip folds back along it at the nose and turns up again at the forehead, so the last of the neck's point stands up
 * out of the top of the head as the horn. Each fold wraps round the outside: with the fold-back tucked in, the horn's
 * turn grazes 8 layers. The horn is coloured gold with a pen on both sides, and an eye drawn on each side of the head.
 */
export function unicorn() {
  const r = new Recipe({ id: 'unicorn', title: 'Unicorn', sheet: { size: [1, 1], front: '#f8f5fb', back: '#dccbf0' } });
  const { B, Pc, onLeft } = horseBody(r);
  const rightHalf = r.lying((p) => p[0] > B[0]);
  const leftHalf = onLeft();
  // Held by the body, between the legs.
  const body = r.sheetAt([B[0] + 0.18, Pc[1] - 0.1]);

  // The tail: the right inner flap's point swung out level, as the horse's, but round the outside.
  const tailDir: Vec2 = [Math.SQRT1_2, Math.SQRT1_2];
  r.collapse(
    { title: 'Make the tail', text: 'Open the bottom right point a little and wrap it round the outside, so it sticks out level to the right: the tail.', kind: 'reverse' },
    [{ through: [table(...Pc), table(...add(Pc, tailDir))], kind: 'outside', only: rightHalf }],
    r.sheetAt([B[0] - 0.18, Pc[1] - 0.1]),
  );

  // The neck is the left inner flap, the quarter of the sheet round the corner (−0.5, −0.5), its tip pointing down
  // until the unicorn stands. How far along it from the tip a point of it is, on the sheet:
  const neck = ([u, v]: Vec2) => u < 0 && v < 0;
  const fromTip = ([u, v]: Vec2) => (u + v + 1) / Math.SQRT2;
  const corner = paper(-0.5, -0.5);
  const poll: Vec2 = add(r.where(corner), [0, -1], POLL);
  // Where the head points: left (forwards, once turned round) and up (down, once turned round).
  const head: Vec2 = [-Math.cos(rad(HEAD_DOWN)), -Math.sin(rad(HEAD_DOWN))];
  r.collapse(
    { title: 'Make the head', text: 'Open the tip of the bottom left point and wrap it round the outside, out to the left, for the head. The rest of that point is the neck.', kind: 'reverse' },
    [{ through: [table(...poll), table(...add(poll, add(head, [0, 1])))], kind: 'outside', only: leftHalf }],
    body,
  );

  // The head's tip folded back along it at the nose, round the outside: all the paper past the poll creases.
  const nose = add(poll, head, NOSE);
  const across: Vec2 = [-head[1], head[0]];
  r.collapse(
    { title: 'Fold the tip back', text: 'Open the tip of the head and wrap it back round the outside at the nose, so it lies back along the head.', kind: 'reverse' },
    [{ through: [table(...nose), table(...add(nose, across))], kind: 'outside', only: (c) => neck(c) && fromTip(c) < POLL - 0.005 }],
    body,
  );

  // Turned up at the forehead, round the outside again: only the paper folded back, not the head it lies on.
  const back: Vec2 = [-head[0], -head[1]];
  const forehead = add(nose, back, FOREHEAD);
  const horn: Vec2 = [-Math.cos(rad(HORN_UP)), Math.sin(rad(HORN_UP))];
  const before = r.current;
  r.collapse(
    { title: 'Make the horn', text: 'Wrap the tip round the outside once more, at the forehead, so it stands up and forwards out of the top of the head: the horn.', kind: 'reverse' },
    [{ through: [table(...forehead), table(...add(forehead, add(back, horn)))], kind: 'outside', only: (c) => neck(c) && fromTip(c) < POLL - NOSE - 0.005 }],
    body,
  );
  // The horn's faces: the paper that last fold moved.
  const hornPaper = moved(toFlat(before), toFlat(r.current));
  // The eye: on the head, just behind the forehead and a little below the head's middle line (above it until the
  // unicorn is turned round), on the paper there.
  const eyeAt = r.sheetAt(add(add(forehead, back, (NOSE - FOREHEAD) * 0.45), across, 0.012));
  r.rotate(180, { title: 'Stand it up', text: 'Turn the unicorn round so it stands on its legs.' });

  // The horn coloured in on the side facing up, and an eye drawn on the head, where it's widest behind the nose.
  const marks = () => {
    const faces = toFlat(r.current).sort((a, b) => b.layer - a.layer);
    const fills = faces
      .filter((f) => hornPaper.some((poly) => inside(poly, centre(f.paper))))
      .flatMap((f) => {
        const outline = topOutline(faces, f);
        return outline ? [{ fill: outline, colour: GOLD }] : [];
      });
    const eye = r.where(eyeAt);
    const ring = Array.from({ length: 12 }, (_, i): Vec2 => [eye[0] + EYE_SIZE * Math.cos((i * Math.PI) / 6), eye[1] + EYE_SIZE * Math.sin((i * Math.PI) / 6)]);
    return [...fills, { fill: ring }];
  };
  r.draw({ title: 'Colour the horn and draw an eye', text: 'With a gold pen, colour in the horn. Then draw an eye on the head.' }, marks());
  r.turnOver('Turn the unicorn over, left to right.');
  r.draw({ title: 'Colour the other side', text: 'Colour the horn on this side too, and draw the other eye.' }, marks());
  r.turnOver('Turn it back over. Your unicorn is ready!');
  return r.build();
}

/** The sheet patches (faces' outlines on the sheet) that moved from one frame to the next. */
function moved(before: ReturnType<typeof toFlat>, after: ReturnType<typeof toFlat>): Vec2[][] {
  return after
    .filter((f) => {
      const c = centre(f.paper);
      const was = before.find((g) => inside(g.paper, c));
      if (!was) return false;
      const [p, q] = [placeOn(was)(c), placeOn(f)(c)];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6;
    })
    .map((f) => f.paper);
}

/** Where a point of the sheet lies on the table, as part of face `f`. */
function placeOn(f: { world: Vec2[]; paper: Vec2[] }): (p: Vec2) => Vec2 {
  const [a, b, c] = [0, 1, 2].map((i) => f.paper[i]);
  const [A, B, C] = [0, 1, 2].map((i) => f.world[i]);
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  return (p) => {
    const s = ((p[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (p[1] - a[1])) / det;
    const t = ((b[0] - a[0]) * (p[1] - a[1]) - (p[0] - a[0]) * (b[1] - a[1])) / det;
    return [A[0] + s * (B[0] - A[0]) + t * (C[0] - A[0]), A[1] + s * (B[1] - A[1]) + t * (C[1] - A[1])];
  };
}

const centre = (poly: Vec2[]): Vec2 => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

/** Whether `p` is inside the convex outline `poly`, either way round. */
function inside(poly: Vec2[], p: Vec2): boolean {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    if (Math.abs(cross) < 1e-12) continue;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

/**
 * Face `f`'s outline, starting from a point just inside one of its edges where `f` is the top face (`faces` top first),
 * so a pen mark drawn round it lands on `f`; or none, if paper above covers `f` along every edge.
 */
function topOutline(faces: ReturnType<typeof toFlat>, f: ReturnType<typeof toFlat>[number]): Vec2[] | undefined {
  const w = f.world;
  const c = centre(w);
  for (let i = 0; i < w.length; i++) {
    const [a, b] = [w[i], w[(i + 1) % w.length]];
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const p: Vec2 = [m[0] + (c[0] - m[0]) * 1e-4, m[1] + (c[1] - m[1]) * 1e-4];
    if (faces.find((g) => inside(g.world, p)) === f) return [p, ...w.slice(i + 1), ...w.slice(0, i + 1)];
  }
  return undefined;
}
