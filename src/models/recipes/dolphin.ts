import { lineThrough, sideOf } from '../../fold/geometry2d';
import { locate, paper, Recipe, table } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { fishBase } from './fish-base';

/**
 * The traditional dolphin, following the order of folds at origami.me/dolphin: a fish base with its flaps
 * turned to one end, that end pleated into a snout, a short cut splitting the other end into the tail's two
 * flukes, then folded in half, a fluke folded up and a fin down, turned over, the other fluke folded down and the
 * other flap swivelled up over the back as the dorsal fin, and turned over to finish.
 */
export function dolphin() {
  const r = new Recipe({ id: 'dolphin', title: 'Dolphin', sheet: { size: [1, 1], front: '#f6f3ec', back: '#5b7f9e' } });
  // The flaps lie on top of the edges folded in beside them, as on real paper, so the front fin can fold down over them.
  const { h, k, sheet, onDiamond, flap } = fishBase(r, 'Start white side up, with a corner pointing towards you.', { flapsOver: true });
  r.rotate(-90, { title: 'Turn it', text: 'Turn it a quarter turn, so the two flaps point to the left.' }).turnOver('Turn it over.');
  // Lying flat now: the flap end (the sheet's corner (½, −½)) at (−h, 0) on the left, the tail end at (h, 0).
  const nose = sheet(0, -h);
  const tail = sheet(0, h);
  // The snout: the left point folded to the middle, then back out a quarter of the way to the new edge.
  const flat = r.current;
  r.onto(paper(...nose), table(0, 0), { title: 'Fold the point in', text: 'Fold the left point to the middle.' });
  const folded = r.current;
  const point = (c: Vec2) => Math.hypot(...([0, 1] as const).map((i) => locate(flat, c)[i] - locate(folded, c)[i])) > 1e-6;
  const edge = -h / 2;
  const pleat = edge - edge / 4;
  r.along(table(pleat, -1), table(pleat, 1), table(-0.1, 0), {
    title: 'Fold it back out',
    text: 'Fold the point back to the left, a quarter of the way from the edge to the middle, so a little of it sticks out.',
    only: point,
  });
  // The tail: a short cut along the middle from its point splits it into two flukes.
  r.cut(paper(...tail), table(h - 0.16, 0), {
    title: 'Cut the tail',
    text: 'With scissors, cut a short way along the middle crease from the right point. This makes the two flukes.',
  });
  r.along(table(-1, 0), table(1, 0), table(0.2, 0.1), { title: 'Fold in half', text: 'Fold the bottom half up onto the top half.' });
  // The flukes: each half of the cut tail turns about a 45° line inside the cut, one up and one down. Each
  // half's tip is found where it lies now, and the line runs back from a point 0.13 in from it.
  const half = (s: number) => (c: Vec2) => s * onDiamond(c)[0] > 0 && onDiamond(c)[1] > 0.3;
  const fluke = (s: number, up: boolean, step: { title: string; text: string }) => {
    const tip = r.where(paper(...sheet(s * 0.005, h - 0.01)));
    const back = Math.sign(r.where(paper(0, 0))[0] - tip[0]);
    const base: Vec2 = [tip[0] + back * 0.13, tip[1]];
    return r.along(table(...base), table(base[0] - back, base[1] + (up ? -1 : 1)), table(...tip), { ...step, only: half(s) });
  };
  fluke(1, true, { title: 'Fold up a fluke', text: 'Fold the top layer of the tail up on a slant, inside the cut.' });
  // The front fin, as origami.me folds it: the flap on this side, joined to the body along its crease from P (where
  // the kite creases meet, now the top of the back) down to the belly, folds on a line from P halfway between where
  // its tip points and straight down, so the tip hangs straight below the belly. (Both flaps were bent out from the
  // sides until December 2026. Folded down with the fish base's flaps tucked under the edges beside them, as the
  // whale's are, this one went through the edge lying over it, 0.010 deep.)
  const P = r.where(paper(...sheet(k, 0)));
  const tip = r.where(paper(...sheet(h, 0)));
  const down = (Math.atan2(tip[1] - P[1], tip[0] - P[0]) + Math.PI / 2) / 2;
  r.along(table(...P), table(P[0] + Math.cos(down), P[1] + Math.sin(down)), paper(...sheet(h, 0)), {
    title: 'Fold a fin down',
    text: 'Fold the flap on this side down, on a line from the top of its crease, so its tip hangs below the belly: a fin.',
    only: (c) => flap(c, 1),
  });
  r.turnOver('Turn it over.');
  fluke(-1, false, { title: 'Fold down the other fluke', text: 'Fold the other half of the tail down on a slant, inside the cut.' });

  // The dorsal fin, origami.me's swivel fold. On this side the flap is two layers: the edge folded in below it (the
  // body's outer layer from the tail on, its lower half beyond the flap's crease) and, under that, the flap's upper
  // half, hinged along the crease (from P down to the belly at R) to the edge folded in above it, which is held to the
  // body along the back and at the snout. Both top layers fold up on a line from the belly 0.132 behind R, slanted so
  // the flap's tip lands straight above R, over the back. That line crosses the crease at X. The flap's upper half,
  // below the line, is joined both to what moves (along the flap's folded edge) and, along the crease below X, to what
  // stays, which takes an odd number of creases between: here the line itself, one more crease from X down to the
  // belly halfway between the line (upwards) and straight down, and that same crease through the layer under it, the
  // crease from X to R opening out. Around X the two pieces by R swing up together, and the paper they leave shows as
  // the white triangle origami.me draws. (Lifted out from the side in 3D until December 2026, on the belief that the
  // swivel couldn't be made with rigid paper: a plain fold on the line, of one layer or two, can't fold flat.)
  const T = (p: Vec2) => table(...p);
  const P2 = r.where(paper(...sheet(-k, 0)));
  const tip2 = r.where(paper(...sheet(-h, 0)));
  const R: Vec2 = [P2[0], tip2[1]];
  const behind = Math.sign(R[0] - tip2[0]);
  const B: Vec2 = [R[0] + behind * 0.132, R[1]];
  const top: Vec2 = [R[0], R[1] - Math.sqrt((tip2[0] - B[0]) ** 2 + (tip2[1] - B[1]) ** 2 - 0.132 ** 2)];
  const line = lineThrough(B, [(tip2[0] + top[0]) / 2, (tip2[1] + top[1]) / 2]);
  const meet = (p: Vec2, q: Vec2): Vec2 => {
    const t = sideOf(line, p) / (sideOf(line, p) - sideOf(line, q));
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  const X = meet(R, P2);
  const H = meet(P2, tip2);
  const slant = (Math.atan2(H[1] - X[1], H[0] - X[0]) + Math.PI / 2) / 2;
  const toBelly: Vec2 = [X[0] + Math.cos(slant), X[1] + Math.sin(slant)];
  const across = lineThrough(X, toBelly);
  const onFlap = (c: Vec2) => -onDiamond(c)[0];
  const edgeBelow = (c: Vec2) => { const [x, z] = [onFlap(c), onDiamond(c)[1]]; return x > 0 && z > 0 && x / k + z / h > 1 - 1e-9; };
  const flapHalf = (c: Vec2) => flap(c, -1) && onDiamond(c)[1] < 0;
  const edgeAbove = (c: Vec2) => { const [x, z] = [onFlap(c), onDiamond(c)[1]]; return x > k - 1e-9 && z < 0 && z < -(x - k); };
  const byR = (c: Vec2) => { const w = r.where(paper(...c)); return sideOf(across, w) * sideOf(across, R) > 0 && w[1] > X[1]; };
  r.collapse(
    {
      title: 'Swivel the dorsal fin up',
      text: 'Lift the flap on this side up over the back, folding it on a slant from the belly a little behind its crease, and press the paper underneath flat into a white triangle. The flap stands up as the dorsal fin.',
    },
    [
      { through: [T(B), T(H)], kind: 'valley', only: (c) => edgeBelow(c) || flapHalf(c) },
      { through: [T(X), T(toBelly)], kind: 'mountain', only: flapHalf },
      { through: [T(X), T(toBelly)], kind: 'valley', only: edgeAbove },
      { through: [T(R), T(P2)], kind: 'flat', only: (c) => (flapHalf(c) || edgeAbove(c)) && byR(c) },
    ],
    paper(...sheet(0.05, 0.55)),
  );
  r.turnOver('Turn it over. Your dolphin is done!');
  return r.build();
}
