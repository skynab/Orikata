import { Recipe, table, type ShapeBend } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';

/**
 * The traditional lotus, simplified: the corners folded to the middle three times, as OrigamiOK does, then the last
 * round's corners lifted back out from the middle as four pointed petals, turned right back and curling outwards, and
 * the second round's tips, showing in the middle then, lifted as four inner petals between them. OrigamiOK also folds
 * the corners in once on the back, then pulls each layer of flaps out from underneath, so the back folds hold them and
 * they curl into three rings of petals. Rigid paper can't stretch round those folds, so Orikata leaves them out.
 */
export function lotus() {
  const r = new Recipe({ id: 'lotus', title: 'Lotus', card: 'finished', sheet: { size: [1, 1], front: '#3f9a4a', back: '#f2a7c3' } });
  // Each round folds the four corners of the square to the middle, leaving a square half the size, turned 45°.
  const round = (corners: Vec2[], step: { title: string; text: string }) =>
    r.together(step, (q) => {
      for (const c of corners) q.onto(table(...c), table(0, 0), { title: step.title });
    });
  const square = (s: number): Vec2[] => [[-s, -s], [s, -s], [s, s], [-s, s]];
  const diamond = (s: number): Vec2[] => [[0, -s], [s, 0], [0, s], [-s, 0]];
  const sign = Math.sign;

  round(square(0.5), { title: 'Fold the corners to the middle', text: 'Start green side up. Fold all four corners to the middle.' });
  // The paper each corner of the second round folds in: what the inner petals are made of.
  const flaps = diamond(0.5).map(([x, z]) => r.lying(([a, b]) => a * sign(x) + b * sign(z) > 0.25));
  round(diamond(0.5), { title: 'And again', text: 'Fold the four new corners to the middle.' });
  // The paper each corner of this last round folds in: what it lifts back out as a petal.
  const corners = square(0.25).map(([x, z]) => r.lying(([a, b]) => a * sign(x) + b * sign(z) > 0.25));
  round(square(0.25), { title: 'And once more', text: 'Fold the corners to the middle a third time, and crease hard.' });

  // Each corner's flaps open about the edge they were folded on, their tips rising from the middle and turning right
  // back over, curling out. Curled in eight bends: in four, each 42.5°, the stack's layers met at the second 2.2
  // layers through each other (where they rest, the limit is 1.5); in eight, 0.9. At 100°, in four bends, they stood
  // up round the middle (until December 2026).
  const petal = ([x, z]: Vec2, k: number): ShapeBend => ({
    through: [table(x / 2 + z / 2, z / 2 - x / 2), table(x / 2 - z / 2, z / 2 + x / 2)],
    moving: table(x * 0.1, z * 0.1),
    degrees: 170,
    segments: 8,
    only: corners[k],
  });
  // With the petals back, the second round's flaps show in the middle, their tips meeting there. Each is held at its
  // sides by the petals either side of it (folded on from its edges by the last round), so it lifts only between
  // them: about the line joining the corners where it meets them, halfway out, its tip curling out a little past
  // upright, less far than the petals.
  const inner = ([x, z]: Vec2, k: number): ShapeBend => {
    const [dx, dz] = [sign(x) / 8, sign(z) / 8];
    return {
      through: [table(dx - dz, dz + dx), table(dx + dz, dz - dx)],
      moving: table(dx / 10, dz / 10),
      degrees: 120,
      segments: 8,
      only: (c) => flaps[k](c) && !corners.some((corner) => corner(c)),
    };
  };
  return r
    .shape({ title: 'Open the petals', text: 'Lift each corner’s flaps from the middle and fold them right back, curling outwards, into four petals.' }, square(0.25).map(petal))
    .shape({ title: 'Open the inner petals', text: 'Lift the tips of the four flaps now showing in the middle and curl them outwards, between the first petals. Your lotus is done!' }, diamond(0.5).map(inner))
    .build();
}
