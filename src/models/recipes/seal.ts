import { paper, Recipe, table, type ShapeBend } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { fishBase } from './fish-base';

/**
 * The traditional seal, after origami.me/seal: a fish base folded in half and turned on its side, the front
 * point reverse-folded up for the neck, the fish base's flaps turned forward as flippers, the tail turned up and
 * the head turned forward, each by a reverse fold.
 */
export function seal() {
  const r = new Recipe({ id: 'seal', title: 'Seal', sheet: { size: [1, 1], front: '#f6f3ec', back: '#8a7a5c' } });
  const { h, k, sheet, onDiamond } = fishBase(r);
  // Behind, so the fish base's flaps end up outside the body, one on each side, as origami.me's diagrams show (the
  // base turned over, then folded in half): folded over the front, they lay inside it, under the body's outer layer,
  // and the upper flipper stood on that layer to turn up, 1.7 mm off the paper it's joined to (until December 2026).
  r.along(table(0, -1), table(0, 1), table(-0.1, 0), { title: 'Fold in half', text: 'Fold the left half behind onto the right.', kind: 'mountain' });
  r.rotate(90, { title: 'Turn it', text: 'Turn it a quarter turn, so the flaps point to the left.' });
  // Lying on its side now: the fold along the bottom (z = spine), the head end on the left, the tail on the
  // right. Each reverse fold swings a point up between the layers about the line bisecting where it points
  // and where it should, through a point on the bottom fold. The neck and tail bend on the way (bend/reverse.ts):
  // rigid, each point swung through the layers either side of it as it landed (0.0060 and 0.0048; bent, 0.0027 and
  // 0.0026, December 2026).
  const spine = r.where(paper(0, 0))[1];
  const swing = (root: number, from: Vec2, to: Vec2): [Vec2, Vec2] => {
    const bis: Vec2 = [from[0] + to[0], from[1] + to[1]];
    return [[root, spine], [root + bis[0], spine + bis[1]]];
  };
  const dir = (deg: number): Vec2 => [Math.cos((deg * Math.PI) / 180), -Math.sin((deg * Math.PI) / 180)];
  const neck = swing(-0.12, [-1, 0], dir(110));
  r.collapse(
    { title: 'Raise the neck', text: 'Open the left point a little and push it up between the layers, for the neck.', kind: 'reverse' },
    [{ through: [table(...neck[0]), table(...neck[1])], kind: 'inside' }],
    paper(...sheet(0, h * 0.6)),
    undefined,
    {},
  );
  const tail = swing(0.6, [1, 0], dir(50));
  r.collapse(
    { title: 'Turn the tail up', text: 'Push the right point up between the layers, for the tail.', kind: 'reverse' },
    [{ through: [table(...tail[0]), table(...tail[1])], kind: 'inside' }],
    paper(...sheet(0, -h * 0.2)),
    undefined,
    {},
  );
  // The head: the neck's tip turned forward and down, between its layers.
  const nose = sheet(0, -h);
  const tip = r.where(paper(...nose));
  const up = dir(110);
  const hb: Vec2 = [tip[0] - up[0] * 0.1, tip[1] - up[1] * 0.1];
  const fwd = dir(200);
  r.collapse(
    { title: 'Turn the head', text: 'Push the tip of the neck forward between its layers, for the head.', kind: 'reverse' },
    [{ through: [table(...hb), table(hb[0] + up[0] + fwd[0], hb[1] + up[1] + fwd[1])], kind: 'inside', only: (c) => Math.hypot(c[0] - nose[0], c[1] - nose[1]) < 0.4 }],
    paper(...sheet(0, h * 0.6)),
  );
  // The flippers, as origami.me folds them: the fish base's flaps lie one on each side, outside the body, joined to
  // it along their crease from P (where the kite creases meet, at the top) down to the belly, their tips pointing
  // forward along it. Each folds flat on a line from P to the belly a little in front of that crease, so its tip
  // swings down below the belly. (Folded in half with the flaps inside, they couldn't, and were bent out from the
  // sides instead, the upper one standing 1.7 mm off the paper it's joined to: until December 2026.)
  const flap = (s: number) => (c: Vec2) => {
    const [x0, z] = onDiamond(c);
    const x = s * x0;
    return x > k - 1e-9 && z > -(x - k) - 1e-9;
  };
  const P = r.where(paper(...sheet(k, 0)));
  const belly = table(P[0] - (spine - P[1]) / 2, spine);
  r.along(table(...P), belly, paper(...sheet(h, 0)), {
    title: 'Fold a flipper down',
    text: 'Fold the flap on this side down, on a line from its top corner to the belly, so its tip hangs below the body: a flipper.',
    only: flap(1),
  }).along(table(...P), belly, paper(...sheet(-h, 0)), {
    title: 'Fold the other flipper down',
    text: 'Fold the flap on the other side down behind in the same way.',
    kind: 'mountain',
    only: flap(-1),
  });
  // Standing: each flipper's tip folds out square, away from the body, along a line across both, and the seal
  // stands on them, the table's +z (the belly side) going down and its up towards the viewer.
  const hanging = r.where(paper(...sheet(h, 0)));
  const foot = spine + (hanging[1] - spine) * 0.6;
  const feet: ShapeBend[] = [-1, 1].map((s) => ({
    through: [table(-1, foot), table(1, foot)],
    moving: paper(...sheet(s * h, 0)),
    degrees: s * 90,
    only: flap(s),
  }));
  r.assemble({ title: 'Stand it up', text: 'Fold the tip of each flipper out square, and stand the seal up on them. Your seal is done!' }, [
    { sheet: 0, bends: feet, pose: { from: table(hanging[0], foot), to: [0, 0.002, 0], x: [1, 0, 0], up: [0, 0, 1] } },
  ]);
  return r.build();
}
