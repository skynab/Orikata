import { paper, Recipe, table } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';

/** How far past the middle crease each end reaches when it's folded over: they overlap by twice this. */
export const OVERLAP = 0.04;

/**
 * The traditional wallet, following the order of folds at origami.me/wallet, from one square: creased in half
 * and in sixths, the four corners folded to the crease near them and the top and bottom strips folded in over
 * them; turned over and stood up, one end folded up just past the middle and the other folded down and tucked
 * under its side flaps; folded in half like a book, with a pocket each side.
 */
export function wallet() {
  const r = new Recipe({ id: 'wallet', title: 'Wallet', sheet: { size: [1, 1], front: '#f3efe6', back: '#3f7f6e' } }).crease(paper(-0.5, 0), paper(0.5, 0), {
    title: 'Crease down the middle',
    text: 'Plain side up, crease the sheet in half from side to side, then open it.',
  });
  const open = r.mark();
  r.onto(paper(0, 0.5), paper(0, -0.5), { title: 'Fold in half', text: 'Bring the bottom edge up to meet the top edge, and crease.' })
    .along(table(-1, -1 / 3), table(1, -1 / 3), table(0, -0.49), {
      title: 'Crease a third',
      text: 'Take both loose edges down together, a third of the way towards the folded edge.',
    })
    .unfold({ title: 'Open it out', text: 'Open the sheet all the way out. It now has a crease across it near the top and another near the bottom.', to: open });
  r.together({ title: 'Fold the corners in', text: 'Take each corner in to the crossways crease nearest to it.' }, (q) => {
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) q.onto(paper(x * 0.5, z * 0.5), table(x / 3, z / 3), { title: '' });
  });
  r.together({ title: 'Fold the edges in', text: 'Turn the strips at the top and bottom in on their creases, covering the folded corners.' }, (q) => {
    for (const z of [-1, 1]) q.along(table(-1, z / 3), table(1, z / 3), table(0, z * 0.49), { title: '' });
  });
  // The strips just folded in, corners and all: the flaps the far end tucks under.
  const strip = ([, v]: Vec2) => Math.abs(v) > 1 / 3;
  r.turnOver('Turn the paper over.');
  r.rotate(90, { title: 'Turn it round', text: 'Give it a quarter turn, so the folded strips lie along the left and right sides.' });

  // The bottom folds up to just past the middle, and the top folds down to just past it the other way, tucked
  // under the bottom end's side strips.
  const end = 0.5;
  const fold = (end - OVERLAP) / 2;
  const bottom = r.lying(([, z]) => z > fold);
  r.along(table(-1, fold), table(1, fold), table(0, end - 0.01), {
    title: 'Fold the bottom up',
    text: 'Lift the lower edge up until it passes the middle crease by a little.',
  });
  r.collapse(
    { title: 'Tuck the top in', text: 'Bring the upper edge down past the middle as well, and slip it beneath the side flaps of the lower half.' },
    [{ through: [table(-1, -fold), table(1, -fold)], kind: 'valley' }],
    r.sheetAt([0, 0.1]),
    (c) => strip(c) && bottom(c),
  );
  r.along(table(0, -1), table(0, 1), table(-0.3, 0), {
    title: 'Fold in half',
    text: 'Close the left half over the right. Your wallet is done, with a pocket inside each half.',
  });
  return r.build();
}
