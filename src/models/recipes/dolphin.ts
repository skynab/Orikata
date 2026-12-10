import { locate, paper, Recipe, table, type At } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { fishBase } from './fish-base';

/**
 * The traditional dolphin, following the order of folds at origami.me/dolphin: a fish base with its flaps
 * turned to one end, that end pleated into a snout, a short cut splitting the other end into the tail's two
 * flukes, then folded in half, a fluke folded up and a fin down, turned over, the other fluke folded down and the
 * other flap lifted out. (origami.me raises that flap above the back as a dorsal fin with a swivel fold, which opens
 * the layer under it into a white triangle; its creases aren't found yet, so here it's lifted out from the side.)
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

  // The other flap, lifted out from the body. origami.me raises it above the back with a swivel fold: lifted on a
  // line from the belly, 0.13 behind its crease, up across it, its tip comes to 0.38 above the belly, over the back
  // (0.29), white side out. But the layer under it is joined to the body along its crease, part of which lies on the
  // side that moves, so that layer has to squash open into the white triangle origami.me draws, on creases not yet
  // found (a plain fold on the line, of the top layer or both, can't fold flat). Lifted out from the side for now.
  const d = (h - k) / 2;
  r.shape({ title: 'Lift the other fin', text: 'Lift the flap on this side out from the body, for the other fin. Your dolphin is done!' }, [
    {
      through: [paper(...sheet(-k, 0)), paper(...sheet(-(k + d), -d))] as [At, At],
      moving: paper(...sheet(-h, 0)),
      degrees: 60,
      only: (c: Vec2) => flap(c, -1),
    },
  ]);
  return r.build();
}
