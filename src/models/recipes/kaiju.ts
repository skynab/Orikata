import { toFlat } from '../../fold/fold';
import { locate, paper, Recipe, table, type At, type ShapeBend } from '../../fold/recipe';
import { inside } from '../../fold/select';
import type { FoldFrame, Vec2, Vec3 } from '../../fold/types';

/** How much of the top point folds behind, blunting the snout. */
const SNOUT = 0.13;
/** How far down the back from the blunt top the head turns out, pointing straight forwards. */
const HEAD = 0.26;
/** Where on the head the eye goes: along it from where it turns, and up from its lower edge. */
const EYE: Vec2 = [0.08, 0.06];
/**
 * The snip across the chest: where it starts at the front, below the middle, and where it ends near the back, how far in
 * front of the back and below the middle. It runs just below the flaps' lower creases (from the chest's front corner to
 * the back 0.12 below the middle), so the legs stay joined to the body; it ends well below them, as the tail turns on the
 * crease carrying it on to the back, and that crease's paper, tucked in, would lie over the flaps where they're joined
 * (each leg swung 12 layers through it). There the tail's root on the back stands level with the legs' tips, its own
 * tip a little above: ending at 0.27 or 0.22 below the middle, the head's last turn grazes the neck 7.9 layers deep.
 */
const SNIP_FRONT = 0.02;
const SNIP_END: Vec2 = [0.015, 0.28];
/**
 * The arms' snip: from the front edge this far above the middle, to the shoulder, this far in front of the back and
 * above the middle. Each arm swings on the line from the shoulder rising this far (degrees) towards the front.
 */
const ARM_TOP = 0.38;
const SHOULDER: Vec2 = [0.15, 0.24];
const ARM_HINGE = 25;
/**
 * The plates: each one's top on the back (above the middle) and how far down the back it reaches; each is snipped from
 * its top down and forwards to `PLATE_REACH` beyond its bottom, at `PLATE_SLANT` degrees from the back, and turned out
 * on the crease from there back up to its bottom. Below 0.13 above the middle the flaps' upper parts lie at the back,
 * joined to the body, and a plate's crease can't fold flat across them.
 */
const PLATES: [number, number][] = [
  [0.31, 0.1],
  [0.205, 0.08],
];
const PLATE_REACH = 0.08;
const PLATE_SLANT = 32;
/** How far each leg turns out to its side as it stands (degrees), below the knee, this far below the middle. */
const SPLAY = 12;
const KNEE = 0.06;

const rad = (a: number) => (a * Math.PI) / 180;

/**
 * A kaiju, Orikata's own generic monster, from one square with four snips: the traditional fish base, as the whale folds
 * it, folded in half with its back the fold. The fish base's two flaps fold down below the chest for the legs, as the
 * whale's fins fold below its belly; a snip across the chest frees the bottom point but at the back, so it reverse-folds
 * back between the layers for a thick tail, sloping a little up behind; a snip down into the shoulder frees a strip of the
 * neck's front edge each side to swing forwards for an arm; the top point, its tip folded behind for a blunt snout, turns
 * out round the outside for the head, an eye and a row of teeth drawn each side; and two snips into the back free tabs
 * that reverse-fold out between the layers to stand behind it as plates. It stands on its legs and the tail's root.
 *
 * Until 9 December 2026 it was eight squares put together in 3D (the same body standing on feet turned out of the
 * bottom point; a tail, arms and five plates each a square of its own), and until 6 December six squares, the body a
 * kite folded in half: a tall wedge with no legs and a sliver of a head.
 *
 * What the folds' order and kinds come from: each step plays through no more than 2.6 layers of paper, where most
 * other ways went 5 to 50. The legs fold straight down: turned any way forwards, the head's last turn grazes 5.2 layers
 * of the neck. The tail and plates tuck in between the layers: wrapped round the outside, the tail passes 10 layers and
 * the plates 12. The tail turns out before the legs fold down, or it swings 38 layers under them; the head turns out
 * before the plates, or it wraps 18 layers through the first one. Bent on the way (fold/bend/reverse.ts) the legs went
 * deeper. The flaps can't be the arms: swung forwards they reach only to the chest's front corner, and the body would
 * need narrowing to show them; the legs would then have to come from the bottom point, split in two by a snip into
 * slivers too thin for legs or tail.
 */
export function kaiju() {
  // Half the diagonal of the square, and where an edge folded to the middle crease from the top or bottom corner
  // crosses the side-to-side diagonal: where the fish base's side corners end up.
  const k = Math.SQRT1_2;
  const q = k * (Math.SQRT2 - 1);
  const r = new Recipe({
    id: 'kaiju',
    title: 'Kaiju',
    // Its card shows it finished, standing.
    card: 'finished',
    sheet: { size: [1, 1], front: '#8fae94', back: '#3d5c4c' },
  });
  const T = (x: number, z: number): At => table(x, z);
  // A point on the sheet given as (x, z) on the diamond before anything is folded, and back.
  const sheet = (x: number, z: number): Vec2 => [(x - z) / Math.SQRT2, (x + z) / Math.SQRT2];
  const D = ([u, v]: Vec2): Vec2 => [(u + v) / Math.SQRT2, (v - u) / Math.SQRT2];
  const centre = (poly: Vec2[]): Vec2 => [poly.reduce((t, p) => t + p[0], 0) / poly.length, poly.reduce((t, p) => t + p[1], 0) / poly.length];
  // The paper a step moved, as a test on a face's centre on the sheet.
  const movedSince = (before: FoldFrame) => {
    const patches = toFlat(r.current)
      .filter((f) => {
        const c = centre(f.paper);
        const [a, b] = [locate(before, c), locate(r.current, c)];
        return Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-6;
      })
      .map((f) => f.paper);
    return (c: Vec2) => patches.some((poly) => inside(poly, c));
  };
  // Which side of the line from `a` to `b` a point is on, as a sign.
  const sideOf = (a: Vec2, b: Vec2, p: Vec2) => Math.sign((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]));

  // The fish base, as the whale folds it (`fishBase`): creased down the middle and across, its edges to the middle
  // crease, then collapsed with its flaps laid upwards. The crease across is made in turn with the lower edges' fold, so
  // the step ends folded and shows how it goes.
  r.rotate(45, { title: 'Start with a diamond', text: 'Start with the square light side up, a corner pointing towards you.' });
  r.crease(T(-k, 0), T(k, 0), { title: 'Crease down the middle', text: 'Fold the left corner to the right corner.' });
  r.together(
    { title: 'Fold a kite', text: 'Fold the bottom corner up to the top corner, and unfold. Then fold the lower edges to the middle crease.' },
    (s) => {
      s.crease(T(0, k), T(0, -k), { title: '' });
      for (const sx of [-1, 1]) s.edgeOnto([T(0, k), T(sx * k, 0)], [T(0, k), T(0, -k)], { title: '' });
    },
    { inTurn: true },
  );
  r.unfold({ title: 'Unfold', text: 'Open it back up, leaving the creases.' });
  r.together({ title: 'Fold the upper edges in', text: 'Now fold the upper edges to the middle crease.' }, (s) => {
    for (const sx of [-1, 1]) s.edgeOnto([T(0, -k), T(sx * k, 0)], [T(0, -k), T(0, k)], { title: '' });
  });
  r.unfold({ title: 'Unfold', text: 'Open it back up, leaving the creases.' });
  const creases: { through: [At, At]; kind: 'valley' | 'mountain'; only: (c: Vec2) => boolean }[] = [];
  for (const s of [-1, 1]) {
    const side = (c: Vec2) => s * D(c)[0] > 0;
    const outer = (c: Vec2) => s * D(c)[0] > q - 1e-9;
    const P = T(s * q, 0);
    creases.push(
      { through: [T(0, -k), P], kind: 'valley', only: (c) => side(c) && D(c)[1] < 0 },
      { through: [T(0, k), P], kind: 'valley', only: (c) => side(c) && D(c)[1] > 0 },
      { through: [P, T(s * k, 0)], kind: 'mountain', only: outer },
      { through: [P, T(s * (q + 0.1), -0.1)], kind: 'valley', only: (c) => outer(c) && D(c)[1] < 0 },
    );
  }
  r.collapse(
    {
      title: 'Collapse into a fish base',
      text: 'Push the left and right corners in along the creases, so the edges meet in the middle and each corner pinches up into a little flap. Lay both flaps upwards.',
    },
    creases,
    paper(0, 0),
  );
  const top = -k + SNOUT;
  r.along(T(-1, top), T(1, top), T(0, -k), {
    title: 'Blunt the top point',
    text: 'Fold the tip of the top point behind, a little way down: the end of the snout.',
    kind: 'mountain',
  });
  r.turnOver('Turn the paper over.');
  // Folded in half, the flaps outside, its back (the fold) on the right and its front on the left until it stands.
  r.along(T(0, -1), T(0, 1), T(0.1, 0), { title: 'Fold in half', text: 'Fold the right half over onto the left.' });

  // The tail: the bottom point, freed by the snip but at the back, pushed back in between the layers on the crease from
  // the snip's end up to the back, so it sticks out behind. The crease takes everything on the body's side of its
  // line, and past it only what's below the snip: a compound fold creases where the pieces it cuts on both sides of its
  // line pass its test, so the line, carried on past the snip's end, creases nothing.
  const start: Vec2 = [-q - 0.01, SNIP_FRONT];
  const end: Vec2 = [-SNIP_END[0], SNIP_END[1]];
  r.cut(T(...start), T(...end), {
    title: 'Snip across the chest',
    text: 'With scissors, snip through every layer from the front, just below the flaps, down almost to the back. Leave a little uncut at the back.',
  });
  // The snip's own line, carried on to the back: any other line from its end leaves a sliver of paper between the two
  // that doesn't fold again the same way from the file.
  const tailRoot: Vec2 = [0, end[1] - (end[0] * (end[1] - start[1])) / (end[0] - start[0])];
  const below = (p: Vec2) => sideOf(start, end, p) < 0;
  const bodySide = sideOf(tailRoot, end, [-0.2, -0.3]);
  const tailCrease = r.lying((p) => sideOf(tailRoot, end, p) === bodySide || below(p));
  r.collapse(
    {
      title: 'Reverse-fold the tail',
      text: 'Push the bottom point back between the layers, on the line carrying the snip on to the back, so it sticks out behind: the tail.',
      kind: 'reverse',
    },
    [{ through: [T(...tailRoot), T(...end)], kind: 'inside', only: tailCrease }],
    r.sheetAt([-0.05, -0.1]),
  );

  // The legs: the flaps folded down as the whale folds its fins, but on the line straight across the middle, so each
  // hangs straight down along the back. The flaps are the side corners' halves below the line from the side corners up
  // and out at 45°, as the whale picks them; the one on the right half lies on top.
  const flap = (s: number) => (c: Vec2) => {
    const [x0, z] = D(c);
    const x = s * x0;
    return x > q - 1e-9 && z > -(x - q) - 1e-9;
  };
  const beforeLegs = r.current;
  r.together(
    { title: 'Fold the legs down', text: 'Fold the flap on this side down on the line straight across the middle, so it hangs down: a leg. Fold the flap behind down the same way.' },
    (s) => {
      s.along(T(0, 0), T(1, 0), paper(...sheet(-k, 0)), { title: '', only: flap(-1) });
      s.along(T(0, 0), T(1, 0), paper(...sheet(k, 0)), { title: '', kind: 'mountain', only: flap(1) });
    },
  );
  const isLeg = movedSince(beforeLegs);

  // The arms: a snip down from the neck's front edge into the shoulder, and the strip in front of it (a leaf each side)
  // swung forwards and down on the line from the snip's end rising to the front edge. Everything in front of the snip's
  // line is picked; the fold moves only what's past the line it folds on.
  const E1: Vec2 = [(-q * (k - ARM_TOP)) / k - 0.01, -ARM_TOP];
  const S0: Vec2 = [-SHOULDER[0], -SHOULDER[1]];
  r.cut(T(...E1), T(...S0), {
    title: 'Snip the arms',
    text: 'Snip through every layer from the front edge of the neck down into the shoulder, nearly parallel to the edge.',
    only: (c) => !isLeg(c),
  });
  const hinge: Vec2 = [S0[0] - Math.cos(rad(ARM_HINGE)), S0[1] - Math.sin(rad(ARM_HINGE))];
  const front = sideOf(S0, E1, [-0.3, -0.2]);
  const armSide = r.lying((p) => sideOf(S0, E1, p) === front);
  // A point in the middle of an arm: halfway between the snip and the front edge, a third of the way up.
  const zm = S0[1] + 0.35 * (E1[1] - S0[1]);
  const xCut = S0[0] + ((zm - S0[1]) * (E1[0] - S0[0])) / (E1[1] - S0[1]);
  const mid: Vec2 = [(xCut + (-q * (k + zm)) / k) / 2, zm];
  const leaf = (s: number) => (c: Vec2) => armSide(c) && !isLeg(c) && s * D(c)[0] > 0;
  const armAt = [1, -1].map((s) => r.sheetAt(mid, leaf(s)));
  r.together(
    { title: 'Fold the arms forward', text: 'Fold the strip in front of the snip forwards and down, on a line from the end of the snip up to the front edge: an arm. Fold the strip behind the same way.' },
    (s) => {
      s.along(T(...S0), T(...hinge), armAt[0], { title: '', only: leaf(1) });
      s.along(T(...S0), T(...hinge), armAt[1], { title: '', kind: 'mountain', only: leaf(-1) });
    },
  );

  // The head: the blunt top turned out round the outside on the line halving straight up and straight forwards.
  const root: Vec2 = [0, top + HEAD];
  r.collapse(
    { title: 'Outside-reverse-fold the head', text: 'Open the blunt top a little and wrap it round the outside, so it points forwards: the head.', kind: 'reverse' },
    [{ through: [T(...root), T(root[0] - 1, root[1] - 1)], kind: 'outside' }],
    r.sheetAt([-0.05, -0.1]),
  );

  // The plates: each a tab of the back, snipped from the back down and forwards, pushed out backwards between the
  // layers on the crease from the snip's end back up to the back, so it stands up and back behind it. Each crease takes
  // everything on the body's side of its line, and past it only the tab behind the snip.
  const tabs = PLATES.map(([high, long]) => {
    const A: Vec2 = [0.01, -high];
    const C: Vec2 = [0, -high + long];
    const B: Vec2 = [C[0] - PLATE_REACH * Math.sin(rad(PLATE_SLANT)), C[1] + PLATE_REACH * Math.cos(rad(PLATE_SLANT))];
    return { A, B, C };
  });
  r.together({ title: 'Snip the plates', text: 'Snip through every layer from the back edge below the head down and a little forwards, twice, the second lower down.' }, (s) => {
    for (const { A, B } of tabs) s.cut(T(...A), T(...B), { title: '', only: (c) => !isLeg(c) });
  });
  // Each crease picks whole faces, as the paper lies now: those wholly on the body's side of its line, and those behind
  // the snip that its line crosses (between the back and the snip's end, as the line runs behind the snip there) or that
  // lie wholly on the tab's side of it. Picked by
  // their pieces instead, as the fold cuts them, the faces it records don't fold again the same way from the file.
  const tabFaces = ({ A, B, C }: { A: Vec2; B: Vec2; C: Vec2 }) => {
    const behind = sideOf(A, B, [0.05, (A[1] + B[1]) / 2]);
    const tabSide = sideOf(C, B, A);
    const len = Math.hypot(B[0] - C[0], B[1] - C[1]);
    const along = (p: Vec2) => ((p[0] - C[0]) * (B[0] - C[0]) + (p[1] - C[1]) * (B[1] - C[1])) / len;
    const cross = (a: Vec2, b: Vec2, p: Vec2) => (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
    const patches = toFlat(r.current)
      .filter((f) => {
        if (isLeg(centre(f.paper))) return false;
        const sides = f.world.map((p) => sideOf(C, B, p));
        // Wholly on the body's side: held, with the paper the fold is anchored on.
        if (sides.every((v) => v !== tabSide)) return true;
        if (sideOf(A, B, centre(f.world)) !== behind) return false;
        if (sides.every((v) => v === tabSide)) return centre(f.world)[1] < B[1];
        // Crossed by the line: only between the back and the snip's end, wherever its edges cross it.
        const crossings = f.world.flatMap((p, i) => {
          const q2 = f.world[(i + 1) % f.world.length];
          const [dp, dq] = [cross(C, B, p), cross(C, B, q2)];
          if ((dp > 0) === (dq > 0) || dp === dq) return [];
          const t = dp / (dp - dq);
          return [along([p[0] + t * (q2[0] - p[0]), p[1] + t * (q2[1] - p[1])])];
        });
        return crossings.every((x) => x > -1e-6 && x < len + 1e-6);
      })
      .map((f) => f.paper);
    return (c: Vec2) => patches.some((poly) => inside(poly, c));
  };
  const tabCreases = tabs.map((tab) => ({ through: [T(...tab.C), T(...tab.B)] as [At, At], kind: 'inside' as const, only: tabFaces(tab) }));
  tabCreases.forEach((c, i) =>
    r.collapse(
      i
        ? { title: 'Reverse-fold the other plate', text: 'And the strip behind the lower snip, the same way.', kind: 'reverse' }
        : {
            title: 'Reverse-fold a plate',
            text: 'Push the strip behind the upper snip out backwards between the layers, on a line from the end of the snip back up to the back, so it stands up behind: a plate.',
            kind: 'reverse',
          },
      [c],
      r.sheetAt([-0.1, -0.1]),
    ),
  );

  // The face, each side: an eye, and a row of teeth just above the head's lower edge from the snout back. The head's
  // lower edge runs forwards (the table's −x) from where it turns; up the head is up the table.
  const onHead = (a: number, b: number): Vec2 => [root[0] - a, root[1] - b];
  const ring = ([x, z]: Vec2, radius: number): Vec2[] => Array.from({ length: 12 }, (_, i) => [x + radius * Math.cos((i * Math.PI) / 6), z + radius * Math.sin((i * Math.PI) / 6)]);
  const eye = onHead(...EYE);
  const teeth = Array.from({ length: 7 }, (_, i) => onHead(HEAD - 0.012 - i * 0.022, i % 2 ? 0.026 : 0.007));
  const eyePaper = r.sheetAt(eye);
  const teethPaper = teeth.map((p) => r.sheetAt(p));
  r.draw({ title: 'Draw a face', text: 'Draw a fierce eye and a row of sharp teeth on the head.' }, [{ fill: ring(eye, 0.016) }, { line: teeth }]);
  r.move({ title: 'Turn the kaiju over', text: 'Turn the kaiju over, left to right.' }, () => true, { flip: true });
  r.draw({ title: 'Draw the other side of the face', text: 'And an eye and teeth on this side.' }, [
    { fill: ring(r.where(eyePaper), 0.016) },
    { line: teethPaper.map((p) => r.where(p)) },
  ]);
  r.move({ title: 'Turn it back', text: 'Turn the kaiju back over.' }, () => true, { flip: true });

  // Standing up in the body's plane, its front (the table's −x) forwards and the table's −z up. It rests on the legs' tips
  // and the tail's root, level, the tail's tip a little above; each leg turns out to its own side below the knee.
  const floor = Math.max(...toFlat(r.current).flatMap((f) => f.world.map((p) => p[1])));
  const splay: ShapeBend[] = [1, -1].map((s) => ({
    through: [T(-1, KNEE), T(1, KNEE)],
    moving: T(-0.05, KNEE + 0.05),
    degrees: s * SPLAY,
    only: (c: Vec2) => isLeg(c) && s * D(c)[0] > 0,
  }));
  return r
    .assemble({ title: 'Stand it up', text: 'Stand the kaiju up on its legs, a little apart, its tail out behind. Roar!' }, [
      { only: () => true, bends: splay, pose: { from: T(0, floor), to: [0, 0.003, 0] as Vec3, x: [-1, 0, 0], up: [0, 0, -1] } },
    ])
    .build();
}
