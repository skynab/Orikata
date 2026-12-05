import { toFlat } from '../../fold/fold';
import { paper, Recipe, table, type ShapeBend } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { horseBody } from './horse';

/**
 * How far up the neck from its tip the head turns out, and how far below level it points once standing (degrees). The
 * head is as wide as the neck where it turns, so it's short and deep: pointing further down (45°) it reads as a
 * diamond; at 50° the eye misses the paper.
 */
export const POLL = 0.32;
export const HEAD_DOWN = 30;
/** How far from the poll the head's tip folds back (the nose), and how far back from there it turns up (the forehead). */
export const NOSE = 0.11;
export const FOREHEAD = 0.05;
/** How far above level the horn points, forwards, once standing. */
export const HORN_UP = 60;
/**
 * How much of the tail, from its tip, hangs down, and how far below level, once standing. Wrapped round the outside it
 * passes nothing from 65° to 80° (at 60°, 7.5 layers); 0.25 of it grazes 8 to 13 layers at any angle.
 */
export const TAIL_DROP = 0.2;
export const TAIL_DOWN = 70;
/** How far the legs turn out below the belly as it stands, each side's away from the other's (degrees). */
export const SPLAY = 15;
/** The pen colours: the horn, and the mane and tail. And the eye's size, and the mane's width. */
const GOLD = '#e2b23c';
const HAIR = '#9d82db';
const EYE_SIZE = 0.009;
const MANE = 0.04;

const rad = (a: number) => (a * Math.PI) / 180;
const add = (a: Vec2, b: Vec2, k = 1): Vec2 => [a[0] + k * b[0], a[1] + k * b[1]];

/**
 * A unicorn from one square, Orikata's own, with the look of OrigamiOK's (Imai Yudai's) but folded another way: the
 * traditional horse's body (`horseBody`, after origami.me/horse), with its tail and head turned out round the
 * outside, a horn from the head's own tip, and stood up on its legs.
 *
 * The tail and head wrap round the outside rather than tucking in between the flap's layers as the horse's do:
 * tucked, rigid paper passes through the stack as the point swings in (the horse's tail and head, 11 layers, over
 * `GRAZE`); wrapped round, it passes nothing. The tail's end is turned down again, round the outside, so it hangs
 * behind. The head is the neck's tip turned out forwards, `POLL` from the tip. Its tip folds back along it at the nose
 * and turns up again at the forehead, so the last of the neck's point stands up out of the top of the head as the
 * horn. Each fold wraps round the outside: with the fold-back tucked in, the horn's turn grazes 8 layers.
 *
 * The horn is coloured gold with a pen, and a mane down the back of the neck and the hanging tail lilac, on both
 * sides, with an eye drawn on each side of the head. Lying flat (until 5 December 2026, uncoloured but for the horn)
 * it read as a cut-out horse; stood up, its legs splayed below the belly, it reads as a unicorn.
 */
export function unicorn() {
  const r = new Recipe({
    id: 'unicorn',
    title: 'Unicorn',
    // Its card shows its last flat step, lying on its side, coloured: stood up on edge, a slanted view from above
    // squashes it.
    sheet: { size: [1, 1], front: '#f8f5fb', back: '#dccbf0' },
  });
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

  // Its end turned down, round the outside: the tail lies along the line across through the top of the cut, its tip
  // (the corner (0.5, 0.5)) 0.5 to the right, and its end turns up (down, once the unicorn is turned round). All the
  // tail's paper creases, past its first fold: the right inner flap's quarter, less than 0.5 along from the tip.
  const tail = ([u, v]: Vec2) => u > 0 && v > 0 && (1 - u - v) / Math.SQRT2 < 0.495;
  const drop = add(r.where(paper(0.5, 0.5)), [-1, 0], TAIL_DROP);
  const dropLine = add(drop, [1 + Math.cos(rad(TAIL_DOWN)), -Math.sin(rad(TAIL_DOWN))]);
  const beforeDrop = r.current;
  r.collapse(
    { title: 'Turn the tail down', text: 'Wrap the end of the tail round the outside, so it hangs down behind.', kind: 'reverse' },
    [{ through: [table(...drop), table(...dropLine)], kind: 'outside', only: tail }],
    body,
  );
  // The tail's hair: the end that hangs down. The rest lies along the back, the rump.
  const tailPaper = moved(toFlat(beforeDrop), toFlat(r.current));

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
  const beforeHorn = r.current;
  r.collapse(
    { title: 'Make the horn', text: 'Wrap the tip round the outside once more, at the forehead, so it stands up and forwards out of the top of the head: the horn.', kind: 'reverse' },
    [{ through: [table(...forehead), table(...add(forehead, add(back, horn)))], kind: 'outside', only: (c) => neck(c) && fromTip(c) < POLL - NOSE - 0.005 }],
    body,
  );
  const hornPaper = moved(toFlat(beforeHorn), toFlat(r.current));
  // The eye: on the head, just behind the forehead and a little below the head's middle line (above it until the
  // unicorn is turned round), on the paper there. The mane runs down the back of the neck, from just below the poll to
  // the top of the cut, where the neck meets the back.
  const eyeAt = r.sheetAt(add(add(forehead, back, (NOSE - FOREHEAD) * 0.45), across, 0.012));
  const maneTop = r.sheetAt(add(poll, [0, -1], 0.02));
  const withers = r.sheetAt(Pc);
  r.rotate(180, { title: 'Turn it round', text: 'Turn the unicorn round so its legs point down.' });

  // The horn coloured gold on the side facing up, the mane and tail lilac, and an eye drawn on the head.
  const marks = () => {
    const faces = toFlat(r.current).sort((a, b) => b.layer - a.layer);
    const whole = (patches: Vec2[][], colour: string) =>
      faces
        .filter((f) => patches.some((poly) => inside(poly, centre(f.paper))))
        .flatMap((f) => {
          const outline = topOutline(faces, f, f.world);
          return outline ? [{ fill: outline, colour }] : [];
        });
    // The mane: a strip down the back of the neck, on the side of it the neck lies.
    const [top, foot] = [r.where(maneTop), r.where(withers)];
    const along: Vec2 = [foot[0] - top[0], foot[1] - top[1]];
    const len = Math.hypot(...along);
    let out: Vec2 = [-along[1] / len, along[0] / len];
    const mid = add(top, along, 0.5);
    if (!faces.some((f) => inside(f.world, add(mid, out, MANE / 2)))) out = [-out[0], -out[1]];
    const strip: Vec2[] = [top, foot, add(foot, out, MANE), add(top, out, MANE)];
    const mane = faces.flatMap((f) => {
      const piece = clip(strip, f.world);
      const outline = piece.length > 2 && Math.abs(area(piece)) > 1e-7 ? topOutline(faces, f, piece) : undefined;
      return outline ? [{ fill: outline, colour: HAIR }] : [];
    });
    const eye = r.where(eyeAt);
    const ring = Array.from({ length: 12 }, (_, i): Vec2 => [eye[0] + EYE_SIZE * Math.cos((i * Math.PI) / 6), eye[1] + EYE_SIZE * Math.sin((i * Math.PI) / 6)]);
    return [...whole(hornPaper, GOLD), ...whole(tailPaper, HAIR), ...mane, { fill: ring }];
  };
  r.draw({ title: 'Colour the horn, mane and tail', text: 'With a gold pen, colour in the horn. With a lilac one, colour a mane down the back of the neck, and the tail. Then draw an eye on the head.' }, marks());
  r.turnOver('Turn the unicorn over, left to right.');
  r.draw({ title: 'Colour the other side', text: 'Colour the horn, mane and tail on this side too, and draw the other eye.' }, marks());
  r.turnOver('Turn it back over.');

  // Stood up on its legs, in the body's plane: the table's x stays x, its z (down the table) goes down.
  const faces = toFlat(r.current);
  const feet = Math.max(...faces.flatMap((f) => f.world.map((p) => p[1])));
  const [wx, wz] = r.where(withers);
  // The legs splayed: below the belly's lowest point (the sheet's centre), where nothing joins the near legs to the far
  // ones, each side's legs turn out, the near ones towards you, the far ones away. Its two sides can't open about its
  // back, as the bull's do: they're joined along the inner flaps' folds, which run up the middle from the belly's point
  // into the neck.
  const [, belly] = r.where(paper(0, 0));
  const knee = belly + 0.01;
  // A side: the front or back flap of the square base, and the halves of the inner flaps folded with it.
  const near = ([u, v]: Vec2) => (u > 0 && v < 0) || (u > 0 && v > 0 && u > v) || (u < 0 && v < 0 && u > v);
  const legs: ShapeBend[] = [1, -1].map((s) => ({
    through: [table(wx - 1, knee), table(wx + 1, knee)],
    moving: table(wx, knee + 0.05),
    degrees: s * SPLAY,
    only: (c: Vec2) => s > 0 === near(c),
  }));
  const high = knee - wz + (feet - knee) * Math.cos(rad(SPLAY)) + 0.002;
  return r
    .assemble({ title: 'Stand it up', text: 'Stand the unicorn up on its four legs, the near ones and the far ones a little apart. Your unicorn is ready!' }, [
      { only: () => true, bends: legs, pose: { from: table(wx, wz), to: [0, high, 0], x: [1, 0, 0], up: [0, 0, 1] } },
    ])
    .build();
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
const area = (poly: Vec2[]) => poly.reduce((s, p, i) => s + p[0] * poly[(i + 1) % poly.length][1] - poly[(i + 1) % poly.length][0] * p[1], 0) / 2;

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

/** The part of the convex outline `subject` inside the convex outline `by`, either way round. */
function clip(subject: Vec2[], by: Vec2[]): Vec2[] {
  const sense = Math.sign(area(by));
  let out = subject;
  for (let i = 0; i < by.length && out.length; i++) {
    const [a, b] = [by[i], by[(i + 1) % by.length]];
    const side = (p: Vec2) => sense * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const next: Vec2[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length];
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp >= 0 !== sq >= 0) {
        const t = sp / (sp - sq);
        next.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    });
    out = next;
  }
  return out;
}

/**
 * The outline `poly` (inside face `f`), starting from a point just inside one of its edges where `f` is the top face
 * (`faces` top first), so a pen mark drawn round it lands on `f`; or none, if paper above covers it along every edge.
 */
function topOutline(faces: ReturnType<typeof toFlat>, f: ReturnType<typeof toFlat>[number], poly: Vec2[]): Vec2[] | undefined {
  const c = centre(poly);
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = [poly[i], poly[(i + 1) % poly.length]];
    const m: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const p: Vec2 = [m[0] + (c[0] - m[0]) * 1e-3, m[1] + (c[1] - m[1]) * 1e-3];
    if (faces.find((g) => inside(g.world, p)) === f) return [p, ...poly.slice(i + 1), ...poly.slice(0, i + 1)];
  }
  return undefined;
}
