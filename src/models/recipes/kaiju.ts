import { toFlat } from '../../fold/fold';
import { paper, Recipe, table, type At, type ShapeBend } from '../../fold/recipe';
import type { Vec2, Vec3 } from '../../fold/types';

/** How much of the body's top point folds behind, blunting the snout. */
const SNOUT = 0.1;
/** How far down the back from the blunt top the head turns out, and how far below level it points (degrees). */
const HEAD = 0.3;
const HEAD_DOWN = 10;
/** How far up the back from the bottom point the feet turn out. */
const FOOT = 0.36;
/**
 * The feet's crease, from the back, turns this far (degrees) from straight down: so the feet's tip and the corner
 * behind them, where the crease meets the chest's edge, stand level on the table. The chest's lower edge closes on
 * the back at 22.5°, and the crease makes its angle with the back's turned end 67.5°, so both reach the table.
 */
const FOOT_TURN = 33.75;
/** Where on the head the eye goes: along it from where it turns, and up from its lower edge. */
const EYE: Vec2 = [0.08, 0.06];
/**
 * The arms: half the diagonal of their square, how far below level they point (degrees), how far in front of the
 * chest's corner their wide end sits, and how far each half opens to its side (degrees).
 */
const ARM = 0.1;
const ARM_DOWN = 40;
const ARM_OFF = 0.008;
const ARM_OPEN = 35;
/** The tail: half the diagonal of its square, and how far each half opens either side of its fold (degrees). */
const TAIL = 0.36;
const TAIL_OPEN = 12;
/** The back plates: each square's side, from the lowest up; they stand in a row up the back below the head. */
const BACK_PLATES = [0.11, 0.13, 0.1];
const PLATE_GAP = 0.006;
/** The tail's plates: each square's side, and how far along the tail's fold from the back it stands. */
const TAIL_PLATES: [number, number][] = [
  [0.1, 0.14],
  [0.08, 0.34],
];
const PLATES = [...BACK_PLATES, ...TAIL_PLATES.map(([s]) => s)];

const rad = (a: number) => (a * Math.PI) / 180;

/**
 * A kaiju, Orikata's own generic monster, standing upright in 3D. The body is a fish base folded in half, its back
 * the fold: a column wide at the chest, where the fish base's side corners are, narrowing to the neck and the legs.
 * Its top point, blunted by folding the tip behind, is turned out forwards with an outside reverse fold for a
 * squared-off head, an eye and a row of teeth drawn each side. Its bottom point is turned out forwards round the
 * outside for the feet, at the angle that sets their tip and the corner behind them level, so it stands on them.
 * The fish base's two flaps lie down inside the body.
 *
 * The tail is a kite folded in half lying behind, its side corner and tip on the table and its fold rising 22.5° to
 * the back, its halves opened a little either side of the fold. The arms are a small kite folded in half, its wide
 * end at the chest's corner, pointing forwards and down, its halves opened out one to each side. The plates are
 * small squares folded in half into triangles: three standing up the back, the biggest in the middle, and two along
 * the top of the tail.
 *
 * Until 6 December 2026 the body was a kite with its top corner folded behind, so it stood on that edge, folded in half,
 * its long point turned out for the head: a tall wedge, widest at the floor, with no legs, and the kite's 22.5° point
 * for a head, a sliver. The arms from the fish base's flaps were tried: each is held along two creases from the
 * chest's corner, so no fold swings one out in front.
 */
export function kaiju() {
  // Half the diagonal of each square: the body; and where an edge folded to the middle crease from the top or bottom
  // corner crosses the side-to-side diagonal, which is where the fish base's side corners end up.
  const k = Math.SQRT1_2;
  const q = k * (Math.SQRT2 - 1);
  const t = TAIL;
  const hide = { front: '#8fae94', back: '#3d5c4c' };
  // The tail's top shows its front once it's a kite, so it's dark on both sides.
  const tailColours = { front: '#4a6b5b', back: '#3d5c4c' };
  const bone = { front: '#ece4ca', back: '#d4c8a2' };
  const r = new Recipe({
    id: 'kaiju',
    title: 'Kaiju',
    // Its card shows it finished, standing, as a sheet's flat state is only its pieces laid out.
    card: 'finished',
    sheets: [
      { size: [1, 1], ...hide, origin: [0, 0], at: [0, 0] },
      { size: [t * Math.SQRT2, t * Math.SQRT2], ...tailColours, origin: [10, 0], at: [1.05, -0.2] },
      ...PLATES.map((s, i) => ({ size: [s, s] as Vec2, ...bone, origin: [20 + 10 * i, 0] as Vec2, at: [0.75 + 0.18 * i, 0.55] as Vec2 })),
      { size: [ARM * Math.SQRT2, ARM * Math.SQRT2], ...tailColours, origin: [90, 0], at: [1.55, -0.45] },
    ],
  });
  const body = ([u]: Vec2) => u < 5;
  const tail = ([u]: Vec2) => u > 5 && u < 15;
  const plates = PLATES.map((_, i) => ([u]: Vec2) => u > 15 + 10 * i && u < 25 + 10 * i);
  const arms = ([u]: Vec2) => u > 85;

  // The body, tail and arms: turned to diamonds and creased down the middle.
  const kites = [body, tail, arms];
  r.together({ title: 'Start with three diamonds', text: 'Take the big square, light side up, the middle-sized one and the little dark one, and turn each so a corner points towards you.' }, (s) => {
    for (const only of kites) s.move({ title: '' }, only, { degrees: 45 });
  });
  const centres = [0, 10, 90].map((u) => r.where(paper(u, 0)));
  const [bx, bz] = centres[0];
  // Where a point of the body's sheet lay on the table as a diamond, from its middle: x across, z down the table.
  const [o, ou, ov] = [paper(0, 0), paper(0.4, 0), paper(0, 0.4)].map((p) => r.where(p));
  const D = ([u, v]: Vec2): Vec2 => [((ou[0] - o[0]) * u + (ov[0] - o[0]) * v) / 0.4, ((ou[1] - o[1]) * u + (ov[1] - o[1]) * v) / 0.4];
  const T = (x: number, z: number): At => table(bx + x, bz + z);
  const halves = [k, t, ARM];
  r.together({ title: 'Fold the diamonds in half', text: 'Fold each diamond’s left corner over to its right corner.' }, (s) => {
    kites.forEach((only, i) => {
      const [x, z] = centres[i];
      s.onto(table(x - halves[i], z), table(x + halves[i], z), { title: '', only });
    });
  });
  r.unfold({ title: 'Unfold', text: 'Open them back up, leaving a crease down the middle of each.' });

  // The body: the fish base, as the whale folds it (`fishBase`), here for one sheet of several. Creased across and its
  // edges to the middle first: the collapse picks the faces each crease folds by their centres, and an uncreased half
  // of the diamond has its centre on the line across (creased along its edges but not across, it can't fold flat).
  // The crease across is made in turn with the lower edges' fold, so the step ends folded and shows how it goes.
  const edges = (s: Recipe, ez: number) => {
    for (const sx of [-1, 1]) s.edgeOnto([T(0, ez), T(sx * k, 0)], [T(0, ez), T(0, -ez)], { title: '', only: body });
  };
  r.together(
    {
      title: 'Fold the big diamond into a kite',
      text: 'Fold the big diamond’s bottom corner up to its top corner, and unfold. Then fold its lower edges to the middle crease.',
    },
    (s) => {
      s.crease(T(0, k), T(0, -k), { title: '', only: body });
      edges(s, k);
    },
    { inTurn: true },
  );
  r.unfold({ title: 'Unfold', text: 'Open it back up, leaving the creases.' });
  r.together({ title: 'Fold its upper edges in', text: 'Now fold its upper edges to the middle crease.' }, (s) => edges(s, -k));
  r.unfold({ title: 'Unfold', text: 'Open it back up, leaving the creases.' });
  // Then each side corner's edges come in along those creases, the corner pinching up into a flap, laid down.
  const creases: { through: [At, At]; kind: 'valley' | 'mountain'; only: (c: Vec2) => boolean }[] = [];
  for (const s of [-1, 1]) {
    const side = (c: Vec2) => body(c) && s * D(c)[0] > 0;
    const outer = (c: Vec2) => body(c) && s * D(c)[0] > q - 1e-9;
    const P = T(s * q, 0);
    creases.push(
      { through: [T(0, -k), P], kind: 'valley', only: (c) => side(c) && D(c)[1] < 0 },
      { through: [T(0, k), P], kind: 'valley', only: (c) => side(c) && D(c)[1] > 0 },
      { through: [P, T(s * k, 0)], kind: 'mountain', only: outer },
      { through: [P, T(s * (q + 1), 1)], kind: 'valley', only: (c) => outer(c) && D(c)[1] > 0 },
    );
  }
  r.collapse(
    {
      title: 'Collapse into a fish base',
      text: 'Push the big diamond’s left and right corners in along the creases, so the edges meet in the middle and each corner pinches up into a little flap. Lay both flaps down.',
    },
    creases,
    paper(0, 0),
  );
  r.together({ title: 'Fold the others into kites', text: 'Fold the lower edges of the other two diamonds to their middle creases.' }, (s) => {
    [1, 2].forEach((i) => {
      const [x, z] = centres[i];
      const d = halves[i];
      for (const sx of [-1, 1]) s.edgeOnto([table(x, z + d), table(x + sx * d, z)], [table(x, z + d), table(x, z - d)], { title: '', only: kites[i] });
    });
  });

  // The snout: the body's top point blunted, its tip folded behind. Then all three folded in half, the body's flaps
  // going inside.
  const top = -k + SNOUT;
  r.along(T(-1, top), T(1, top), T(0, -k), {
    title: 'Blunt the top point',
    text: 'Fold the tip of the big diamond’s top point behind, a little way down: the end of the snout.',
    kind: 'mountain',
    only: body,
  });
  r.together({ title: 'Fold them in half', text: 'Fold the left half of the body, the tail and the arms behind, along their middle creases.' }, (s) => {
    kites.forEach((only, i) => {
      const [x, z] = centres[i];
      s.along(table(x, z - 2), table(x, z + 2), table(x - 0.1, z), { title: '', kind: 'mountain', only });
    });
  });

  // The head: the blunt top turned out round the outside, along the line halving straight up the back (up the table,
  // once it stands) and where the head points: forwards and a little down.
  const root: Vec2 = [bx, bz + top + HEAD];
  const headDir: Vec2 = [Math.cos(rad(HEAD_DOWN)), Math.sin(rad(HEAD_DOWN))];
  const along = Math.hypot(headDir[0], headDir[1] - 1);
  const crease: Vec2 = [headDir[0] / along, (headDir[1] - 1) / along];
  r.collapse(
    {
      title: 'Outside-reverse-fold the head',
      text: 'Open the blunt top a little and wrap it round the outside, so it points forwards and a little down: the head.',
      kind: 'reverse',
    },
    [{ through: [table(...root), table(root[0] + crease[0], root[1] + crease[1])], kind: 'outside', only: body }],
    r.sheetAt([bx + 0.05, bz], body),
  );
  // The feet: the bottom point turned out round the outside, pointing forwards and down.
  const heel: Vec2 = [bx, bz + k - FOOT];
  const turn = rad(FOOT_TURN);
  r.collapse(
    {
      title: 'Outside-reverse-fold the feet',
      text: 'Open the bottom point a little and wrap it round the outside, so it points forwards, its tip level with the corner behind it: the feet.',
      kind: 'reverse',
    },
    [{ through: [table(...heel), table(heel[0] + Math.sin(turn), heel[1] + Math.cos(turn))], kind: 'outside', only: body }],
    r.sheetAt([bx + 0.05, bz], body),
  );

  // The face, each side: an eye, and a row of teeth zigzagging just above the head's lower edge from the snout back.
  // The head's lower edge runs from where it turns along `headDir`; up the head is square to it.
  const up: Vec2 = [headDir[1], -headDir[0]];
  const onHead = (a: number, b: number): Vec2 => [root[0] + a * headDir[0] + b * up[0], root[1] + a * headDir[1] + b * up[1]];
  const ring = ([x, z]: Vec2, radius: number): Vec2[] => Array.from({ length: 12 }, (_, i) => [x + radius * Math.cos((i * Math.PI) / 6), z + radius * Math.sin((i * Math.PI) / 6)]);
  const eye = onHead(...EYE);
  const teeth = Array.from({ length: 7 }, (_, i) => onHead(HEAD - 0.012 - i * 0.022, i % 2 ? 0.026 : 0.007));
  const eyePaper = r.sheetAt(eye, body);
  const teethPaper = teeth.map((p) => r.sheetAt(p, body));
  r.draw({ title: 'Draw a face', text: 'Draw a fierce eye and a row of sharp teeth on the head.' }, [{ fill: ring(eye, 0.016) }, { line: teeth }]);
  r.move({ title: 'Turn the body over', text: 'Turn the body over, left to right.' }, body, { flip: true });
  r.draw({ title: 'Draw the other side of the face', text: 'And an eye and teeth on this side.' }, [
    { fill: ring(r.where(eyePaper), 0.016) },
    { line: teethPaper.map((p) => r.where(p)) },
  ]);
  r.move({ title: 'Turn it back', text: 'Turn the body back over.' }, body, { flip: true });

  // The plates: five small squares, as diamonds, folded in half top to bottom into triangles.
  r.together({ title: 'Start the plates', text: 'Take the five little squares, pale side up, and turn each so a corner points towards you.' }, (s) => {
    for (const only of plates) s.move({ title: '' }, only, { degrees: 45 });
  });
  const plateCentres = PLATES.map((_, i) => r.where(paper(20 + 10 * i, 0)));
  r.together({ title: 'Fold the plates in half', text: 'Fold each little diamond in half, top corner down to the bottom one, into a triangle.' }, (s) => {
    plates.forEach((only, i) => {
      const [x, z] = plateCentres[i];
      const h = PLATES[i] * Math.SQRT1_2;
      s.onto(table(x, z - h), table(x, z + h), { title: '', only });
    });
  });

  // Standing up: the body on its feet, the table's −z going up and x forwards (x × up is −z).
  const floor = Math.max(...toFlat(r.current).filter((f) => body(f.paper[0])).flatMap((f) => f.world.map((p) => p[1])));
  const world = ([x, z]: Vec2): Vec3 => [x - bx, floor - z + 0.003, 0];
  // The tail: its kite's half, wide end against the back, tilted so its side corner and its tip rest on the table: its
  // fold rises 22.5° to the back. The table's z (down the fold) goes back and down, its x (out to the side corner)
  // forwards and down.
  const [tx, tz] = centres[1];
  const rise = Math.PI / 8;
  const tHigh = 2 * t * Math.sin(rise) + 0.003;
  // The arms: their kite's half, wide end just in front of the chest's corner, its fold (the table's z) pointing
  // forwards and down, its side corner (the table's x) below, in front of the chest's lower edge.
  const [ax, az] = centres[2];
  const armA = rad(ARM_DOWN);
  const chest = world([bx + q, bz]);
  // A kite folded in half with its halves opened `open` degrees each side of its fold: its sheet's halves either side
  // of the diagonal from its wide end to its point.
  const opened = (only: (c: Vec2) => boolean, u0: number, [x, z]: Vec2, open: number): ShapeBend[] =>
    [1, -1].map((s) => ({
      through: [table(x, z - 1), table(x, z + 1)],
      moving: table(x + 0.02, z),
      degrees: s * open,
      only: (c: Vec2) => only(c) && c[0] - u0 + c[1] > 0 === s > 0,
    }));
  // The back plates: each one's fold up the back (the table's x going up), its point out behind (z going back), in a
  // row from just below where the head turns.
  const plateRow = BACK_PLATES.reduce((sum, s) => sum + s * Math.SQRT2 + PLATE_GAP, 0);
  const neck = world(root)[1] - 0.01;
  return r
    .assemble({ title: 'Stand it up', text: 'Stand the body up on its feet, its back upright and the head looking ahead.' }, [
      { only: body, pose: { from: table(bx, floor), to: [0, 0.003, 0], x: [1, 0, 0], up: [0, 0, 1] } },
    ])
    .assemble({ title: 'Put the tail on', text: 'Lay the tail behind, its fold on top, rising from the table to the back of the body, and open its sides a little.' }, [
      { only: tail, bends: opened(tail, 10, centres[1], TAIL_OPEN), pose: { from: table(tx, tz - t), to: [-0.004, tHigh, 0], x: [Math.sin(rise), -Math.cos(rise), 0], up: [0, 0, 1] } },
    ])
    .assemble({ title: 'Put the arms on', text: 'Set the arms on the front of the chest, pointing forwards and down, and open them out, one to each side.' }, [
      {
        only: arms,
        bends: opened(arms, 90, centres[2], ARM_OPEN),
        pose: { from: table(ax, az - ARM), to: [chest[0] + ARM_OFF, chest[1], 0], x: [-Math.sin(armA), -Math.cos(armA), 0], up: [0, 0, -1] },
      },
    ])
    .assemble(
      {
        title: 'Put the plates on',
        text: 'Stand three plates up the back, their folds against it and their points out behind, the biggest in the middle, and two along the top of the tail. Roar!',
      },
      [
        ...BACK_PLATES.map((size, i) => {
          const below = BACK_PLATES.slice(0, i).reduce((sum, s) => sum + s * Math.SQRT2 + PLATE_GAP, 0);
          const y = neck - plateRow + below + (size * Math.SQRT2) / 2;
          return { only: plates[i], pose: { from: table(...plateCentres[i]), to: [-0.003, y, 0] as Vec3, x: [0, 1, 0] as Vec3, up: [0, 0, -1] as Vec3 } };
        }),
        // Along the tail's fold, which falls back from the body at `rise`: each plate's fold along it, its point
        // standing up square to it.
        ...TAIL_PLATES.map(([, from], j) => {
          const [c, s] = [Math.cos(rise), Math.sin(rise)];
          const to: Vec3 = [-0.004 - from * c - 0.003 * s, tHigh - from * s + 0.003 * c, 0];
          const i = BACK_PLATES.length + j;
          return { only: plates[i], pose: { from: table(...plateCentres[i]), to, x: [c, s, 0] as Vec3, up: [0, 0, -1] as Vec3 } };
        }),
      ],
    )
    .build();
}
