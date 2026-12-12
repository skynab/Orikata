import { toFlat } from '../../fold/fold';
import { inside } from '../../fold/select';
import { Recipe, paper, table, type At } from '../../fold/recipe';
import type { Vec2 } from '../../fold/types';

/**
 * The beak: how far down the back of the head (the folded edge) from the top corner it turns, and how far (degrees
 * from straight up, towards the open edges). Placed as origami.me's diagram 13 has it (0.154 and 47°), the beak played
 * through 5.6 layers; here every step of the head plays through no more than 4.
 */
export const BEAK = 0.13;
export const BEAK_TURN = 40;
/**
 * How far down the comb's tip is folded over, on a level line (its left edge staying on the back of the head):
 * above where the beak's crease meets the open edge, 0.035 down, so the line crosses only the comb.
 */
export const CAP = 0.032;
/** How far in from the right edge the landmarks are pinched. */
export const PINCH = 0.08;
/** The red pen, for the comb and wattle. */
export const RED = '#c8202a';

/** Where the line through a along d meets the line through b along e. */
function meet(a: Vec2, d: Vec2, b: Vec2, e: Vec2): Vec2 {
  const k = ((b[0] - a[0]) * e[1] - (b[1] - a[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0]);
  return [a[0] + k * d[0], a[1] + k * d[1]];
}
const mid = (a: Vec2, b: Vec2): Vec2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** The average of the points' `k`th coordinates. */
const avg = (ps: Vec2[], k: 0 | 1) => ps.reduce((a, p) => a + p[k], 0) / ps.length;
/** The direction square to the one from a to b (the line folding a onto b runs this way, through their middle). */
const across = (a: Vec2, b: Vec2): Vec2 => [a[1] - b[1], b[0] - a[0]];
const deg = Math.PI / 180;
/** The line through `a` that turns paper pointing at angle `from` to point at `to` (degrees on the table), by reflecting it. */
function turning(a: Vec2, from: number, to: number): [At, At] {
  const m = ((from + to) / 2) * deg;
  return [table(...a), table(a[0] + Math.cos(m), a[1] + Math.sin(m))];
}

/**
 * The traditional chicken, following the order of folds at origami.me/chicken, from one square: a triangle pinched at
 * its right edge for its landmarks, its corners folded up to the top, the bottom corner creased, folded in half; the
 * bottom of the fold reverse-folded inside for the feet; each flap squashed down past the back for a wing; the top
 * corner reverse-folded for the beak, out on the open side; the beak's outer point opened back up for the comb, and
 * the comb's tip folded down in front (origami.me turns it down round the outside: see below). The comb's cap is
 * coloured with a red pen and a wattle and an eye drawn on, on both sides, and the hen stood up on her feet.
 *
 * Until December 2026 it left out the wings, its feet turned round the outside, and its beak pointed over the folded
 * edge, so the hen faced the other way and lay flat. origami.me's head faces the open edges, the wings rising behind
 * from the folded edge, its back.
 */
export function chicken() {
  const h = Math.SQRT1_2;
  const t = Math.tan(Math.PI / 8);
  const r = new Recipe({ id: 'chicken', title: 'Chicken', sheet: { size: [1, 1], front: '#f6ead2', back: '#b8602f' } })
    .rotate(45, { title: 'Start as a diamond', text: 'Start with the plain side up and a corner pointing towards you.' })
    .crease(table(-h, 0), table(h, 0), { title: 'Crease down the middle', text: 'Fold the left corner to the right corner, and unfold.' })
    .onto(table(0, h), table(0, -h), { title: 'Fold in half', text: 'Fold the bottom corner up to the top corner, making a triangle.' });
  const [L, R, T, B]: Vec2[] = [[-h, 0], [h, 0], [0, -h], [0, 0]];
  // Landmarks, pinched where they meet the right edge (only that much of each fold is pressed): the left edge
  // folded down onto the bottom edge marks P3; the right corner folded up to P3 marks P4, halfway.
  const P3: Vec2 = [t * h, t * h - h];
  const P4 = mid(R, P3);
  const pinchAt = (at: Vec2, toward: Vec2): [At, At] => {
    const d = Math.hypot(toward[0] - at[0], toward[1] - at[1]);
    return [table(...at), table(at[0] + ((toward[0] - at[0]) / d) * PINCH, at[1] + ((toward[1] - at[1]) / d) * PINCH)];
  };
  r.edgeOnto([table(...L), table(...T)], [table(...L), table(...R)], {
    title: 'Pinch the right edge',
    text: 'Bring the left edge down onto the bottom edge without creasing it all the way: press only where the paper meets the right edge, then open it again. That small pinch marks a point.',
  }).unfold({ pinch: pinchAt(P3, L) });
  // The right corner's fold runs square to the right edge from P4, into the triangle (towards its middle).
  const square: Vec2 = [P4[0] - (P3[1] - R[1]), P4[1] + (P3[0] - R[0])];
  const middle: Vec2 = [0, -h / 3];
  const other: Vec2 = [2 * P4[0] - square[0], 2 * P4[1] - square[1]];
  const far = (p: Vec2) => Math.hypot(p[0] - middle[0], p[1] - middle[1]);
  const inward = far(square) < far(other) ? square : other;
  r.onto(table(...R), table(...P3), {
    title: 'Pinch it again',
    text: 'Bring the right corner up to the pinch, again pressing only along the right edge, then open it out.',
  }).unfold({ pinch: pinchAt(P4, inward) });
  r.together({ title: 'Fold the corners up', text: 'Take both side corners up to meet the top corner.' }, (q) => {
    q.onto(table(...L), table(...T), { title: '' }).onto(table(...R), table(...T), { title: '' });
  });
  // P4 now lies on the right flap, reflected across its fold (z = −x).
  const P4f: Vec2 = [-P4[1], -P4[0]];
  r.onto(table(...B), table(...P4f), { title: 'Crease the bottom corner', text: 'Lift the bottom corner to the second pinch, on the right flap’s edge, crease, and let it back down.' }).unfold();
  // That crease meets the middle at Q and the lower right edge at C.
  const d6 = across(B, P4f);
  const m6 = mid(B, P4f);
  const Q = meet(m6, d6, [0, 0], [0, 1]);
  const C = meet(m6, d6, [0, 0], [1, -1]);
  r.along(table(0, -1), table(0, 1), table(-0.2, -0.3), { title: 'Fold in half', text: 'Fold the left half behind, along the middle crease.', kind: 'mountain' });
  // The feet: the middle below Q folded up onto that crease, then reverse-folded on it, inside, as origami.me folds
  // them. Bent on the way (fold/bend/reverse.ts), its edges kept apart (bend/edges.ts): rigid, its many layers went
  // 10.5 layers through each other as they went in; bent, 3.4. (Until December 2026 they turned round the outside.)
  const dQC: Vec2 = [C[0] - Q[0], C[1] - Q[1]];
  const len = Math.hypot(...dQC);
  const bis: Vec2 = [dQC[0] / len, 1 + dQC[1] / len];
  const F = meet(Q, bis, [0, 0], [1, -1]);
  r.edgeOnto([table(...Q), table(...B)], [table(...Q), table(...C)], { title: 'Crease the feet', text: 'Lay the lower part of the left edge along that crease, crease, and open it again.' }).unfold();
  const anchor = () => r.sheetAt([0.15, -0.35]);
  r.collapse(
    { title: 'Make the feet', text: 'Push the bottom corner up inside the body on that crease, between its two halves, for the feet.', kind: 'reverse' },
    [{ through: [table(...Q), table(...F)], kind: 'inside' }],
    anchor(),
    undefined,
    { edges: true },
  );
  // The wings: each flap (the corners folded up, a pocket closed along the folded edge) has its top swung down over
  // the line taking the second pinch on its edge to the foot of the folded edge, Q: origami.me's squash, a line
  // parallel to the flap's open edge, from A on the folded edge to H on the flap's hinge. Paper can't lie flat with
  // creases ending on a hinge, which runs straight through H, so the flap's corner beyond the line square to the
  // hinge at H (up to U on its edge) lets go of the hinge, and that corner and the two body layers under it fold in
  // on that line: origami.me's mountain fold. Real paper "releases tension" there as it's pressed flat (Origami
  // Resource Center); folded exactly, the body's corner tucks in, as origami.me's next picture shows it. (A fold from
  // A to the flap's corner would lie flat with nothing let go, but turns the wing down 45°; origami.me's lies level.)
  // Flaps by their paper (the sheet's corners at (½, ½) and (−½, −½)), the body's layers either side of the folded
  // edge, and none of the feet, near the middle of the sheet.
  const body = (c: Vec2) => Math.max(Math.abs(c[0]), Math.abs(c[1])) > 0.18;
  const front = (c: Vec2) => body(c) && ((c[0] > 0 && c[1] < 0 && c[0] > -c[1]) || (c[0] < 0 && c[1] > 0 && c[1] > -c[0]));
  const back = (c: Vec2) => body(c) && ((c[0] < 0 && c[1] > 0 && -c[0] > c[1]) || (c[0] > 0 && c[1] < 0 && -c[1] > c[0]));
  const frontFlap = (c: Vec2) => c[0] > 0 && c[1] > 0 && c[0] + c[1] > 0.25;
  const backFlap = (c: Vec2) => c[0] < 0 && c[1] < 0 && c[0] + c[1] < -0.25;
  // The squash's line runs at 45° from A, on the folded edge level with the pinch (the pinch's own line, from the
  // pinch to Q, runs square to it), to H on the hinge (z = −x); U is above H on the flap's edge (z = x − h).
  const A: Vec2 = [0, P4f[1]];
  const H: Vec2 = [-P4f[1] / 2, P4f[1] / 2];
  const U: Vec2 = [H[0], H[0] - h];
  const inCorner = r.lying((p) => p[0] > H[0]);
  const wing = (flap: (c: Vec2) => boolean, layers: (c: Vec2) => boolean, behind: boolean) => {
    const [over, under] = behind ? (['mountain', 'valley'] as const) : (['valley', 'mountain'] as const);
    return [
      { through: [table(...A), table(...H)] as [At, At], kind: over, only: flap },
      { through: [table(...U), table(...H)] as [At, At], kind: under, only: flap },
      { through: [table(...U), table(...H)] as [At, At], kind: over, only: layers },
      { through: [table(0, 0), table(1, -1)] as [At, At], kind: 'flat' as const, only: (c: Vec2) => (flap(c) || layers(c)) && inCorner(c) },
    ];
  };
  const [w1, w2] = [wing(frontFlap, front, false), wing(backFlap, back, true)];
  r.collapse(
    {
      title: 'Squash a wing',
      text: 'Swing the top of the front flap down and to the left until the second pinch on its edge sits at the foot of the left edge, opening its corner as you go, and press it all flat. The part that sticks out past the edge is a wing.',
      kind: 'squash',
    },
    w1,
    r.sheetAt([0.1, -0.6], back),
  );
  // The other wing folded behind, as the first was in front. Turned over and folded like the first, it played through
  // 12.5 layers of its own flap, rigid or bent; folded behind and bent on the way, 2.7.
  r.collapse(
    {
      title: 'Squash the other wing',
      text: 'Do the same to the flap at the back, behind, so the two wings match. (Turn the hen over in your hands for this if that’s easier.)',
      kind: 'squash',
    },
    w2,
    r.sheetAt([0.1, -0.6], front),
    undefined,
    {},
  );
  // The beak: the top corner pushed in between the layers from the folded edge (the back of the head), so it comes
  // out on the open side, pointing up and forward. Only the body's paper turns: the line runs on through the wings.
  const beakLine = turning([0, T[1] + BEAK], -90, -90 + BEAK_TURN);
  const [b0, b1] = beakLine.map((a) => (a as { table: Vec2 }).table);
  const sideOfBeak = (p: Vec2) => (b1[0] - b0[0]) * (p[1] - b0[1]) - (b1[1] - b0[1]) * (p[0] - b0[0]);
  const topSide = Math.sign(sideOfBeak(T));
  const inBeak = r.lying((p) => sideOfBeak(p) * topSide > 0);
  r.collapse(
    { title: 'Make the beak', text: 'Reverse-fold the top corner in between the layers, pushing from the back edge, so it points up and out on the open side: the beak.', kind: 'reverse' },
    [{ through: beakLine, kind: 'inside', only: (c) => c[0] * c[1] < 0 }],
    anchor(),
  );
  // The comb: the beak's outer point swung back up about the beak's crease, its two halves together, so nothing
  // joined to it parts. Turned in, the head's layers turn inside out: its outer point is the inner layer of the
  // body's two (the sheet's corner at (½, −½)), and opened it shows the outside, as origami.me's does. Then its tip
  // folded down in front on a level line, its left edge staying on the back of the head, so the inside shows as a
  // cap. origami.me creases it and turns it down round the outside, a cap either side; here it folds down in front,
  // both layers: opened by folding its two layers over together, the comb lies with its back half over its front,
  // and no stacking can turn its tip down round the outside of that, so the collapse stacked the whole hen afresh,
  // its inner layers over its outer ones and her cream side showing. Opened by a reverse fold instead, nothing
  // moved. Turned down on a slant to the foot of the comb's front edge, a bigger cap landed on the head, under the
  // body's outer layer, out of sight.
  const outer = (c: Vec2) => c[0] > 0 && c[1] < 0 && inBeak(c);
  const tip = toFlat(r.current).find((f) => outer([avg(f.paper, 0), avg(f.paper, 1)]))!;
  r.along(beakLine[0], beakLine[1], table(avg(tip.world, 0), avg(tip.world, 1)), {
    title: 'Open the comb',
    text: 'Pull the beak’s outer point back up, undoing the reverse fold for it alone, so it stands up behind the beak. This is the comb.',
    only: outer,
  });
  r.along(table(0, T[1] + CAP), table(1, T[1] + CAP), table(CAP / 4, T[1] + CAP / 4), {
    title: 'Shape the comb',
    text: 'Fold just the tip of the comb straight down in front, its left edge running down the back of the head, so a little of its inside shows.',
    only: outer,
  });
  // The comb's cap coloured red, a wattle and an eye drawn on the head (facing right, the back of the head on
  // x = 0), then the same on the other side: the paper turns over about the middle of its width. The cap is one
  // face, filled to its outline, drawn a hair inside it; on the other side, the same shape on the comb behind it.
  const xs = toFlat(r.current).flatMap((f) => f.world.map((w) => w[0]));
  const mirror = (p: Vec2): Vec2 => [Math.min(...xs) + Math.max(...xs) - p[0], p[1]];
  const at: Vec2 = [CAP / 3, T[1] + (4 * CAP) / 3];
  const cap = toFlat(r.current)
    .filter((f) => inside(f.world, at))
    .sort((a, b) => b.layer - a.layer)[0].world;
  const capMid: Vec2 = [avg(cap, 0), avg(cap, 1)];
  const capFill = cap.map((p): Vec2 => [capMid[0] + (p[0] - capMid[0]) * 0.97, capMid[1] + (p[1] - capMid[1]) * 0.97]);
  const drawHead = (place: (p: Vec2) => Vec2) => [
    { fill: capFill.map(place), colour: RED },
    ...headMarks().map((m) => ({ fill: m.fill.map(place), ...(m.colour && { colour: m.colour }) })),
  ];
  r.draw({ title: 'Draw the comb', text: 'With a red pen, colour in the comb’s turned-down tip, and draw a wattle under the beak. Give her an eye too.' }, drawHead((p) => p));
  r.turnOver('Turn the hen over, left to right.');
  r.draw({ title: 'Draw the other side', text: 'Draw the comb, wattle and eye on this side too.' }, drawHead(mirror));
  r.turnOver('Turn her back over.');
  // Standing her up on her feet: their bottom edge, from F (where their crease meets the hinge) to their tip (the
  // bottom corner turned in), level on the table, the hen upright facing the viewer, the table's +z going down. It
  // tilts her forward 22.5°, as origami.me's finished hen leans, her wings rising behind. She stands on edge, unopened:
  // her back bends where it meets the feet (the folded edge, then their crease), so its halves can't open without
  // tearing there.
  const toe = r.where(paper(0, 0));
  const lean = Math.atan2(toe[1] - F[1], toe[0] - F[0]);
  r.assemble({ title: 'Stand her up', text: 'Stand her up on her feet, leaning forward a little so her wings rise behind her. Your hen is ready!' }, [
    { only: () => true, pose: { from: table(...F), to: [0, 0.002, 0], x: [Math.cos(lean), Math.sin(lean), 0], up: [0, 0, 1] } },
  ]);
  return r.build();
}

/**
 * A round blob, as a polygon: centre and radii across and down, its first point at angle `start` (radians on the
 * table). A mark goes on the paper under its first point, so that has to be on the paper.
 */
const blob = ([x, z]: Vec2, rx: number, rz = rx, start = 0): Vec2[] =>
  Array.from({ length: 14 }, (_, i) => [x + rx * Math.cos(start + (i * Math.PI) / 7), z + rz * Math.sin(start + (i * Math.PI) / 7)]);

/**
 * What's drawn on the head as the hen lies (facing right, the back of the head on x = 0): a red wattle on the chest
 * under the beak's tip, a dark eye under the beak's crease.
 */
function headMarks(): { fill: Vec2[]; colour?: string }[] {
  return [{ fill: blob([0.083, -0.598], 0.008, 0.014), colour: RED }, { fill: blob([0.038, -0.597], 0.0065) }];
}
