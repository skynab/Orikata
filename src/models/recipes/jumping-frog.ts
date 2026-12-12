import { paper, Recipe, table, type At } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';

/**
 * The jumping frog, from a square folded in half (as Web Japan's Kids Web Japan folds it): a waterbomb base at the
 * top of the strip makes the head, its bottom corners folded up the front legs; the bottom folded up and the sides
 * folded in make the body, whose lower half opens out and folds up into points for the back legs; a pleat across
 * the body is the spring. Push its rear end down with a fingertip and flick off to make it leap.
 */
export function jumpingFrog() {
  // Folded in half, the sheet is a strip w wide, its middle at x = c: the left half of the sheet lies where it was
  // (the back layer), the right half over it, turned over (the front layer).
  const w = 0.5;
  const c = -w / 2;
  const top = -0.5;
  // The strip's top square: its diagonals cross at `centre`, and its bottom edge (`base`) becomes the head's.
  const base = top + w;
  const centre = top + w / 2;
  const q = w / 4;
  const line = (a: Vec2, b: Vec2): [At, At] => [table(...a), table(...b)];

  // Where a bit of paper came from, by its point (u, v) on the sheet: how far it lies across the strip from its
  // middle, the same for both layers (negative on the left), and how far it is along the body from its nearer end.
  // The body runs from the head's base (v = 0) to the sheet's bottom edge (v = w), folded up to meet it.
  const across = ([u]: Vec2) => w / 2 - Math.abs(u);
  const off = (p: Vec2) => Math.abs(across(p));
  const fromEnd = ([, v]: Vec2) => Math.min(v, w - v);
  const onSide = (side: number) => (p: Vec2) => side * across(p) > 1e-6;
  // The waterbomb's front flap: its top half, folded down in front, which the front legs are made from.
  const flap = ([, v]: Vec2) => v < centre;

  const r = new Recipe({ id: 'jumping-frog', title: 'Jumping frog', sheet: { size: [1, 1], front: '#f6f3ec', back: '#3f9b4f' } })
    .onto(paper(0.5, top), table(-0.5, top), {
      title: 'Fold in half',
      text: 'Start white side up. Fold the right edge over to the left edge, making a strip twice as tall as it is wide.',
    })
    .crease(paper(0, top), table(c - w / 2, base), {
      title: 'Crease a diagonal',
      text: 'Fold the top right corner down to the left edge, creasing the top square from corner to corner.',
    })
    .crease(paper(0.5, top), table(c + w / 2, base), {
      title: 'Crease the other diagonal',
      text: 'Do the same with the top left corner. The creases cross in an X.',
    })
    .turnOver('Turn the strip over.')
    .crease(paper(0, top), table(0, base), {
      title: 'Crease across the X',
      text: 'Fold the top edge down to the bottom of the X, so the crease runs through its middle.',
    })
    .turnOver('Turn it back over.')
    .collapse(
      {
        title: 'Collapse into a triangle',
        text: 'Push the sides in along the middle crease and bring the top down flat. The top square becomes a triangle, with the rest of the strip below it.',
      },
      [
        { through: line([c, centre], [c - w / 2, top]), kind: 'valley' },
        { through: line([c, centre], [c + w / 2, top]), kind: 'valley' },
        { through: line([c - w / 2, centre], [c + w / 2, centre]), kind: 'mountain' },
      ],
      paper(-0.25, 0.4),
    )
    // Each front leg: the front flap's bottom corner, four layers, folded up about a line rising from the middle of
    // the triangle's base at 30°, so its tip stands beside the top point, halfway out to the side.
    .together({ title: 'Fold up the front legs', text: 'Fold the triangle’s two bottom corners up, folding from the middle of its bottom edge, so each stands up beside its top point.' }, (r) => {
      const rise = Math.PI / 6;
      for (const side of [-1, 1])
        r.along(table(c, base), table(c + side * 0.2 * Math.cos(rise), base - 0.2 * Math.sin(rise)), table(c + side * (w / 2 - 0.01), base - 0.004), { title: '', layers: 4 });
    })
    .along(table(-1, base + w / 2), table(1, base + w / 2), table(c, base + w - 0.05), {
      title: 'Fold the bottom up',
      text: 'Fold the bottom edge up to the bottom of the triangle.',
    })
    // The sides, and the head's bottom corners with them, fold in to the middle under the front flap: the front legs'
    // outer corners reach past the folds, so the paper folding in tucks in under them.
    .collapse(
      {
        title: 'Fold the sides to the middle',
        text: 'Fold the left and right edges in to meet down the middle. They tuck in under the front legs, whose outer corners stick out past them.',
      },
      [-1, 1].map((side) => ({ through: line([c + side * q, -1], [c + side * q, 1]), kind: 'valley' as const, only: (p: Vec2) => !flap(p) })),
      paper(-0.25, 0.1),
      flap,
      // Bent on the way, still paper judged loosely: rigid, the sides fold up through the legs' corners, which lie on
      // them, and then settle in under them, 6.0 layers through. Bent along the same way, the legs' corners give way:
      // 4.8 layers, stretching 0.1% (December 2026). Judged exactly, 5.6; with edges kept apart too, 5.7.
      { still: 'loose' },
    )
    .crease(paper(-0.25, base + w / 2), table(c, base), {
      title: 'Crease the body',
      text: 'Fold the bottom of the body up to its top, creasing it across the middle.',
    });

  // The body is now 2q tall below the head, with the bottom edge folded up to the top, and its sides folded in to
  // meet: the side flaps. Opening out its lower half: the middle folds up along the crease, and each side flap's lower
  // half opens out flat to the side (`lower`), the paper between turning on two diagonals: from the top of the slit
  // out to the side, and from there back in to the bottom of the slit.
  const lower = (p: Vec2) => fromEnd(p) > q && p[1] > 0;
  const middle = (p: Vec2) => p[1] > centre && off(p) < q;
  r.collapse(
    {
      title: 'Open out the bottom',
      text: 'Pull the two sides of the bottom half apart at the slit between them, folding it up along the crease. It flattens into a wide shape, with points out to the sides.',
    },
    [
      { through: line([-1, q], [1, q]), kind: 'valley', only: middle },
      ...[-1, 1].flatMap((side) => {
        const sideFlap = (p: Vec2) => p[1] > centre && side * across(p) > q;
        return [
          { through: line([c + side * q, -1], [c + side * q, 1]), kind: 'flat' as const, only: lower },
          { through: line([c, base], [c + side * q, q]), kind: 'valley' as const, only: (p: Vec2) => sideFlap(p) && !lower(p) },
          { through: line([c + side * q, q], [c, 2 * q]), kind: 'mountain' as const, only: (p: Vec2) => sideFlap(p) && lower(p) },
        ];
      }),
    ],
    paper(-0.25, 0.05),
    undefined,
    // Bent on the way: rigid, the side flaps' layers either side of the bottom fold meet at its outer corner, through
    // 5.3 layers for a moment as they open out. Bent, they give way there: 4.6 layers, stretching 0.2% (December
    // 2026). With edges kept apart too it goes deeper, 5.2.
    {},
  );

  // The paper that came up in front: the middle's lower half, and the parts of the side flaps that opened out
  // (beyond the diagonal from the top of the slit). The rest of the side flaps stays folded in behind.
  const opened = (p: Vec2) => p[1] > 0 && (off(p) < q ? fromEnd(p) > q : fromEnd(p) > w / 2 - off(p));
  const keptIn = (p: Vec2) => p[1] > centre && off(p) > q && fromEnd(p) < off(p);
  // Each back leg folds down about the line from the top of the slit to a bottom corner, where the paper opened out
  // folds back flat onto what stayed in.
  r.collapse(
    {
      title: 'Fold down the back legs',
      text: 'Fold the two side points down, along lines from the middle of the top edge to the bottom corners. They meet below the body.',
    },
    [-1, 1].flatMap((side) => [
      { through: line([c, base], [c + side * q, q]), kind: 'valley' as const, only: (p: Vec2) => opened(p) && (off(p) < q || onSide(side)(p)) },
      { through: line([c, base], [c + side * q, q]), kind: 'flat' as const, only: (p: Vec2) => keptIn(p) && onSide(side)(p) },
    ]),
    paper(-0.25, 0.05),
  );

  // The spring: a pleat across the body, folded up along the head's base and back down halfway.
  return r
    .together({ title: 'Fold the back legs out', text: 'Fold each back leg out to its side, along a line from the top of the slit, so the feet splay out.' }, (r) => {
      const turn = Math.PI / 8;
      for (const side of [-1, 1]) {
        const leg = (p: Vec2) => opened(p) && onSide(side)(p);
        r.along(table(c, base), table(c + side * 0.3 * Math.sin(turn), base + 0.3 * Math.cos(turn)), table(c + side * 0.004, 2 * q - 0.01), { title: '', only: leg });
      }
    })
    .along(table(-1, base), table(1, base), table(c, q / 2), {
      title: 'Fold the body up',
      text: 'Fold the body up along the bottom of the head, so the back legs point up over it.',
    })
    .along(table(-1, base - q / 2), table(1, base - q / 2), table(c, base - q / 2 - 0.01), {
      title: 'Fold it back down',
      text: 'Fold the top half back down over the fold, so the body is pleated. The pleat is its spring.',
      only: ([, v]) => v > 0,
    })
    .turnOver('Turn the frog over.')
    // Its head points away from you, its tip where the waterbomb's middle was: two little black eyes a little way
    // back from the tip, either side of the middle.
    .draw({ title: 'Draw the eyes', text: 'Draw two little black eyes on the head. Then push its rear end down with a fingertip and flick off: it leaps!' }, [
      { fill: round([c - 0.045, centre + 0.095], 0.014) },
      { fill: round([c + 0.045, centre + 0.095], 0.014) },
    ])
    .build();
}

/** A round mark: a dozen points on a circle. */
function round(at: Vec2, radius: number): Vec2[] {
  return Array.from({ length: 12 }, (_, k) => [at[0] + radius * Math.cos((k * Math.PI) / 6), at[1] + radius * Math.sin((k * Math.PI) / 6)]);
}
