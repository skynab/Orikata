import type { CreaseKind } from '../../fold/collapse';
import { paper, Recipe, table, type At } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { squareBase } from './bird-base';
import { flap, halfA, pageTurn, petal, quarter, squash } from './frog-base';

/**
 * The traditional iris, following the order of folds at origami.me/iris: a square base, its four flaps squashed,
 * then flap by flap a petal fold, the petal folded back down and the flaps either side of it swivelled out; then
 * the bottom narrowed on every side and the petals opened out.
 *
 * The swivel is what kept the iris coming soon until December 2026. Read as a turn of each white kite flap about
 * the petal's corner, rigidly, it pleats the neighbouring flap's half, and no order of the four flaps folds flat
 * (`docs/bending-plan.md`, step 8). origami.me's own picture shows something simpler: each kite flap folds on a new
 * line from that corner, 11.25° (on the sheet) into the flap from the kite crease, so the flap's top edge comes to
 * lie along the petal's lower edge and the bit of flap between the two lines opens out flat again, white side up.
 * Only the flap's own paper changes, and all four flaps fold.
 */
const t = Math.tan(Math.PI / 8);
/** How far along the spine, on the sheet, a petal's hinge runs across it (where frog-base's petal fold lifts). */
const h = 0.5 / (1 + t);
/** How far, on the sheet, each kite flap's new line turns into the flap from its kite crease. */
const SWIVEL = 11.25;
const rad = Math.PI / 180;

type Step = { title: string; text: string };
type Crease = { through: [At, At]; kind: CreaseKind; only: (c: Vec2) => boolean };

/** A point on the sheet's edge, seen from the meet (where a flap's hinge meets its squash line), by its angle from the spine. */
const edgeAt = (degrees: number): Vec2 => [0.5, t * h + (0.5 - h) * Math.tan(degrees * rad)];

/**
 * The petal of the petal-folded flap with spine `d`, lying on top, folded back down along its hinge; then the flaps
 * either side of it swivelled out.
 *
 * In flap terms (along the spine a, out from it b, on each half; see frog-base's `flap`), around the meet M = (h, th):
 * below the hinge lie the petal P (between the spine and the line to the spine's end), the triangle U folded under it
 * (from that line round to the squash line), the kite flap K (from the squash line to the kite crease, its corner the
 * sheet's) and the white paper W inside the kite crease. Folding the petal down creases U across, along the hinge as it
 * lies (a line straight out from M). The swivel moves K's fold from the kite crease to a line 11.25° into K, which
 * turns K's top edge (its join to U) onto the petal's lower edge; so U's crease moves 11.25° the other way, into the
 * half of U under the petal. Every crease at M still balances (Kawasaki: 112.5 + 67.5 = 33.75 + 146.25 = 180).
 */
function petalDownAndSwivel(r: Recipe, d: Vec2, down: Step, swivel: Step) {
  const { at, ab, half } = flap(d);
  const on = (s: number, p: Vec2) => paper(...at(s)(p[0], p[1]));
  const meet = (s: number) => on(s, [h, t * h]);
  const P = (c: Vec2) => [-1, 1].some((s) => half(s)(c) && ab(s)(c)[1] < t * ab(s)(c)[0] && ab(s)(c)[0] > h);
  r.along(table(...r.where(on(1, [h, 0]))), table(...r.where(meet(1))), table(...r.where(on(1, [0.5, 0]))), { ...down, only: P });

  const creases = [-1, 1].flatMap((s): Crease[] => {
    const local = (c: Vec2) => ab(s)(c);
    // Seen from the meet, on the sheet: 0° straight out along the hinge, -45° the spine's end, 22.5° the squash line.
    const angle = (c: Vec2) => Math.atan2(local(c)[1] - t * h, local(c)[0] - h) / rad;
    const U = (c: Vec2) => half(s)(c) && local(c)[0] > h && local(c)[1] < t * local(c)[0] && angle(c) > -45 && angle(c) < 22.5;
    const K = (c: Vec2) => half(s)(c) && local(c)[1] > t * local(c)[0] && (0.5 - h) * (local(c)[1] - t * h) - (0.5 - t * h) * (local(c)[0] - h) < 0;
    const W = (c: Vec2) => half(s)(c) && local(c)[1] > t * local(c)[0] && !K(c);
    return [
      // U's crease moves from straight out to 11.25° below, in the half of U lying under the petal.
      { through: [meet(s), on(s, edgeAt(0))], kind: 'flat', only: U },
      { through: [meet(s), on(s, edgeAt(-SWIVEL))], kind: 'mountain', only: (c) => U(c) && angle(c) < 0 },
      // K folds on a line 11.25° in from the kite crease, the part between the two opening out flat with W.
      { through: [meet(s), on(s, edgeAt(67.5 - SWIVEL))], kind: 'mountain', only: K },
      { through: [meet(s), on(s, [0.5, 0.5])], kind: 'flat', only: (c) => K(c) || W(c) },
    ];
  });
  r.collapse({ ...swivel, kind: 'fold' }, creases, on(1, [0.1, 0.02]));
}

/** The long diamond where it lies now, whichever way round: its top point T, bottom point B, and points by them. */
function axes(r: Recipe) {
  const T = r.where(paper(0, 0));
  const B = r.where(paper(0.5, 0.5));
  const L = Math.hypot(B[0] - T[0], B[1] - T[1]);
  const u: Vec2 = [(B[0] - T[0]) / L, (B[1] - T[1]) / L];
  // Across the diamond, towards the right on the table.
  const p: Vec2 = -u[1] >= 0 ? [-u[1], u[0]] : [u[1], -u[0]];
  const pt = (along: number, across: number): Vec2 => [T[0] + u[0] * along + p[0] * across, T[1] + u[1] * along + p[1] * across];
  return { T, B, pt };
}

/** The half of a quarter (one page of the long diamond) a point of the sheet lies in, as a test on faces' centres. */
const pageOf = ([x, y]: Vec2) => (c: Vec2) =>
  Math.sign(c[0]) === Math.sign(x) && Math.sign(c[1]) === Math.sign(y) && Math.abs(c[0]) < Math.abs(c[1]) === Math.abs(x) < Math.abs(y);

/** The pages on the left (-1) or right (1) of the centre line, top first. */
function pagesOn(r: Recipe, side: number) {
  const { pt } = axes(r);
  const seen: Vec2[] = [];
  for (const c of r.stackAt(pt(0.25, 0.01 * side))) if (!seen.some((s) => pageOf(s)(c))) seen.push(c);
  return seen.map(pageOf);
}

/** Turns the top `n` pages on the right over to the left. */
function turnPages(r: Recipe, n: number, step: Step) {
  const pages = pagesOn(r, 1).slice(0, n);
  return pageTurn(r, (c) => pages.some((p) => p(c)), false, step);
}

/** The top page's outer edge on each side folds to the centre line, from the top point T (the stem's end). */
function narrow(r: Recipe, step: Step) {
  const [left, right] = [pagesOn(r, -1)[0], pagesOn(r, 1)[0]];
  const w = (2 - Math.SQRT2) / 4;
  return r.together({ ...step, kind: 'fold' }, (r) => {
    const { T, B, pt } = axes(r);
    r.edgeOnto([table(...T), table(...pt(0.5 - w, -w))], [table(...T), table(...B)], { title: '', only: left });
    r.edgeOnto([table(...T), table(...pt(0.5 - w, w))], [table(...T), table(...B)], { title: '', only: right });
  });
}

export function iris() {
  const r = new Recipe({ id: 'iris', title: 'Iris', sheet: { size: [1, 1], front: '#7a5bbf', back: '#f6f3ec' } });
  squareBase(r);
  squash(r, [0, -1], {
    title: 'Squash a flap',
    text: 'Lift the right flap upright, open it, and press it flat so its fold lies on the centre line.',
  });
  r.turnOver('Turn the paper over.');
  squash(r, [0, 1], { title: 'Squash the next flap', text: 'Squash the right flap on this side the same way.' });
  pageTurn(r, halfA(1, 1), false, { title: 'Turn a page', text: 'Fold the top layer on the right over to the left, showing another flap.' });
  squash(r, [1, 0], { title: 'Squash the third flap', text: 'Squash it like the others.' });
  r.turnOver('Turn over.');
  pageTurn(r, halfA(-1, -1), false, { title: 'Turn a page', text: 'Fold the top right layer over to the left here too.' });
  squash(r, [-1, 0], { title: 'Squash the last flap', text: 'And squash the last flap.' });

  const kites = { title: 'Crease the lower edges', text: 'Fold the lower edges of the top layer in to the centre line, then unfold.' };
  const swivel = {
    title: 'Swivel the sides out',
    text: 'Swing the flaps either side of the petal out, each turning about the petal’s corner, until its top edge lies along the petal’s lower edge. White paper shows down the middle.',
  };
  petal(r, [-1, 0], kites, {
    title: 'Petal fold',
    text: 'Lift the bottom edge of the coloured layer up along the line between the creases’ tops, pushing its sides in to meet at the centre.',
  });
  petalDownAndSwivel(r, [-1, 0], { title: 'Fold the petal down', text: 'Fold the petal you just made down.' }, swivel);
  r.turnOver('Turn over.');
  petal(r, [1, 0], kites, { title: 'Petal fold this side', text: 'Make the same petal fold on this side.' });
  petalDownAndSwivel(r, [1, 0], { title: 'Fold the petal down', text: 'Fold the petal down again.' }, { title: 'Swivel the sides out', text: 'Swivel the flaps either side of it out the same way.' });
  pageTurn(r, quarter(1, -1), false, { title: 'Turn a page', text: 'Turn the top flap on the right over to the left.' });
  petal(r, [0, -1], kites, { title: 'Petal fold the third flap', text: 'Petal fold this flap too.' });
  petalDownAndSwivel(r, [0, -1], { title: 'Fold the petal down', text: 'Fold its petal down.' }, { title: 'Swivel the sides out', text: 'And swivel its sides out.' });
  r.turnOver('Turn over.');
  pageTurn(r, quarter(-1, 1), false, { title: 'Turn a page', text: 'Turn the top right flap over to the left.' });
  petal(r, [0, 1], kites, { title: 'Petal fold the last flap', text: 'And petal fold the last one.' });
  petalDownAndSwivel(r, [0, 1], { title: 'Fold the petal down', text: 'Fold the last petal down.' }, { title: 'Swivel the sides out', text: 'And swivel out the last two sides.' });

  // A plain side to the front and the back: the frog base's long diamond, each side a quarter of the sheet laid open.
  turnPages(r, 1, { title: 'Turn a page', text: 'Turn one layer on the right over to the left, showing a plain side.' });
  r.turnOver('Turn over.');
  turnPages(r, 1, { title: 'Turn a page', text: 'The same on this side.' });
  r.rotate(180, { title: 'Turn it round', text: 'Turn the model round, so the petals point up and the narrow part is at the bottom.' });
  narrow(r, { title: 'Narrow the bottom', text: 'Fold the lower edges of the top layer in to the centre line.' });
  r.turnOver('Turn over.');
  narrow(r, { title: 'Narrow this side', text: 'The same on this side.' });
  turnPages(r, 2, { title: 'Flip two flaps', text: 'Turn two flaps over from right to left, like pages.' });
  narrow(r, { title: 'Narrow again', text: 'Fold these lower edges in to the centre line too.' });
  r.turnOver('Turn over.');
  turnPages(r, 2, { title: 'Flip two flaps', text: 'Turn two flaps over from right to left here too.' });
  narrow(r, { title: 'Narrow the last edges', text: 'And fold in the last two lower edges.' });

  // The petals open beyond the line across their tips (0.5 from T): nearer T, each flap's two halves are joined at its
  // spine and its quarters' halves at their diagonals, a ring all the way round, so the petals are the four quarters'
  // corners beyond it, as in the lily. The top one opens furthest; the bottom one stays on the table.
  const { B, pt } = axes(r);
  const line = 0.52;
  const height = new Map<string, number>();
  for (const side of [-1, 1])
    r.stackAt(pt((line + Math.SQRT1_2) / 2, 0.01 * side)).forEach(([u, v], i, all) => {
      const key = `${Math.sign(u)},${Math.sign(v)}`;
      height.set(key, Math.max(height.get(key) ?? 0, all.length - i));
    });
  const order = [...height].sort((a, b) => b[1] - a[1]).map(([key]) => key);
  const degrees = [85, 50, 50];
  r.shape(
    { title: 'Open the petals', text: 'Fold the petals out and curl them gently, the front one furthest. Your iris is finished.' },
    order.slice(0, -1).map((key, i) => {
      const [su, sv] = key.split(',').map(Number);
      return {
        through: [table(...pt(line, -1)), table(...pt(line, 1))] as [At, At],
        moving: table(...B),
        degrees: degrees[i],
        segments: 8,
        only: quarter(su, sv),
      };
    }),
  );
  return r.build();
}
