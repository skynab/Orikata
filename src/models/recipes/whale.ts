import { paper, Recipe, type At } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';
import { fishBase } from './fish-base';

/**
 * The traditional whale, following origami.me/whale (its last two steps the other way round): a fish base, its
 * top point folded behind for a blunt head, the sides narrowed, folded in half, the tail turned up by a reverse
 * fold and the fish base's two flaps folded down as fins.
 */
export function whale() {
  const r = new Recipe({ id: 'whale', title: 'Whale', card: 'finished', sheet: { size: [1, 1], front: '#f6f3ec', back: '#3f7cc0' } });
  const { h, k, sheet, onDiamond, T } = fishBase(r);

  // The flaps' tips, where the sheet's side corners went.
  const tip = r.where(paper(...sheet(-h, 0)));
  r.along(T(-1, (tip[1] - h) / 2), T(1, (tip[1] - h) / 2), T(0, -h), {
    title: 'Fold the top point behind',
    text: 'Fold the top point back behind, level with the tips of the two flaps.',
    kind: 'mountain',
  }).turnOver('Turn it over.');

  // The narrow sides: straightened by folding the side corners in a little.
  const narrow = k - 0.05;
  r.along(T(-narrow, -1), T(-narrow, 1), T(-k, 0), { title: 'Fold the left corner in', text: 'Fold the left corner in a little, to straighten the side.' })
    .along(T(narrow, -1), T(narrow, 1), T(k, 0), { title: 'Fold the right corner in', text: 'And the right corner.' })
    .along(T(0, -1), T(0, 1), T(0.1, 0), { title: 'Fold in half', text: 'Fold the right half over onto the left.' })
    .rotate(90, { title: 'Turn it', text: 'Turn it a quarter turn, so the blunt end points left.' });

  // The tail: the thin end, turned up round the outside of the back (the folded edge along the top).
  const xs = r.current.vertices_coords.map((p) => p[0]);
  const zs = r.current.vertices_coords.map((p) => p[2]);
  const [right, back] = [Math.max(...xs), Math.min(...zs)];
  const at = right - 0.24;
  r.collapse(
    { title: 'Turn the tail up', text: 'Open the thin end a little and turn it up round the outside, for the tail.', kind: 'reverse' },
    [{ through: [T(at, back), T(at - 0.1, back + 0.1)], kind: 'outside' }],
    paper(0, 0),
  );
  // The fins, as origami.me folds them: the fish base's two flaps lie flat on the sides, one each side, outside the
  // body, their tips pointing up and forward from the belly. Each folds flat on a line from the top of its crease to
  // the body, halfway between where its tip points and straight down, so the tip lands straight below, hanging under
  // the belly. (Bent out from the sides instead, one up and one down, until December 2026: the comment said no flat
  // fold could swing them below the belly, which was so of the seal's, folded in half with its flaps inside.)
  const flap = (s: number) => (c: Vec2) => {
    const [x0, z] = onDiamond(c);
    const x = s * x0;
    return x > k - 1e-9 && z > -(x - k) - 1e-9;
  };
  const P = r.where(paper(...sheet(k, 0)));
  const fin = r.where(paper(...sheet(h, 0)));
  const top: Vec2 = [P[0], fin[1]];
  const line = (): [At, At] => [T(...top), T(top[0] - 1, top[1] + 1)];
  r.along(...line(), paper(...sheet(-h, 0)), {
    title: 'Fold a fin down',
    text: 'Fold the flap on this side down, on a line from the top of its crease, so its tip hangs below the belly: a fin.',
    only: flap(-1),
  }).along(...line(), paper(...sheet(h, 0)), {
    title: 'Fold the other fin down',
    text: 'Fold the flap on the other side down behind in the same way. Your whale is done!',
    kind: 'mountain',
    only: flap(1),
  });
  return r.build();
}
