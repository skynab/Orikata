# Plan: paper that slides out from under a flap (December 2026)

Two of the steps still on `GRAZES` (src/models/known-clipping.ts) go through paper the same way: paper that moves
starts underneath a flap and ends on top of it, so it has to come out from under the flap's edge on the way. Rigid
paper can't, because the flap is joined to the paper around it on more than one side. Real paper bends the flap up a
little at its free edge and lets the moving paper slide out past it. This plan teaches the bending folds
(`bent`, src/fold/bend/reverse.ts) to do that.

- **The heart, step 12 "Fold the top down"**: 17.6 layers (1.8 mm on a 15 cm sheet) at 0.035 of the way, listed at
  0.013. The top point lies under the white side triangles (faces 0 and 10 of the step's frame) and turns up through
  their edges near the crease. Each triangle's corner touches the crease line, and it's joined along two creases,
  to the paper beneath and to the paper beside it, so lifting it aside rigidly about either would tear the other.
- **The boat, step 8 "Open it into a diamond"**: 16.3 layers (1.7 mm) at 0.965, listed at 0.012. The tuck: the back
  strip's end comes up past the front strip's end (faces 4 and 1), part from above and part from below, which
  `docs/clipping-plan.md` (Progress, "Boat, first squash") found no rigid way round.

## Measured first (2 December 2026)

Each from the step's `.fold` frames, the step made again with `bentWay` (unchanged unless said), and looked at
where the motion check looks (`playing`). Lab script in the session scratchpad; nothing here is committed.

| Tried | Heart, step 12 | Boat, step 8 |
|---|---|---|
| Rigid, as now | 17.6 layers | 16.3 layers |
| Bent on the way as the reverse folds are (`near` 0.08, 16 frames) | 9.2 layers, parting 0.8; 6 s to solve | 7.9 layers, parting 12.9; 46 s |
| Wider region (`near` 0.15, 0.25) | 9.2 layers: no change at all | — |
| The corner found within 0.01, not 1e-6 (below) | 8.4 layers (`near` 0.15); 15 s | — |
| Still paper unguided | 2.0 layers, but it drifts off: the last frame 1052 layers from where the paper lands | — |
| Still paper on a soft guide (strength 0.1, 0.01, 0.001 of the rest) | 10.5, 12.1, 13.4 layers; worse | — |

What that shows:

1. **Bending alone halves both, and no more.** Neither gets under `GRAZE` (5 layers) that way.
2. **No still paper ever bends in the heart's step.** `solveBentWay` finds the corner (the crease's still ends) as
   the moving faces' corners that don't move at all, to 1e-6. In the heart, the hinge's corners rise a layer or
   two as the stack is numbered again, so no corner is found, and only the four moving faces are meshed to bend:
   widening `near` changes nothing. In the boat's step, `moves` counts every face as moving for the same reason
   (faces 0 to 3 turn by nothing, but shift by their layers), so nothing counts as still at all.
3. **Letting the flap give isn't enough.** Freed, the flap floats away; held loosely, it stays put and the point
   goes through it anyway. The cause is in the solver: `side` keeps each point on the side of each triangle that the
   step's end stacks it on, and `nearPairs` keeps a side once seen "for good". The heart's point ends above the
   triangle but starts below it, so from the first frame the contacts push it the wrong way, up through the flap,
   rather than letting it slide out past the flap's free edge and come back over.

## The work

### 1. `bent` for plain folds

The heart's step is an `along` (op `fold`), and only `collapse` takes `bent`. Give `fold` the same option: in
`ops.ts` (`case 'fold'`, and its check, as `bentWayOf` checks a collapse's), on `Recipe.along`, in
`stepTransition` (src/fold/animate/steps.ts) and in `playing` (src/fold/collisions.ts), which both test for
`op.op === 'collapse' && op.bent` now. A shared `bentOn(op)` keeps those in step. On its own this takes the heart from
17.6 to 9.2 layers, so its entry comes down to 0.007, and the step takes about 6 s to make. Small.

✅ Done 2 December 2026: `bent` on `fold` (and so on `along`, `onto` and `edgeOnto`), and `bentOnTheWay(op)` in
ops.ts wherever a step bent on the way was tested for (`stepTransition`, `playedTo`, `playing`, and the bending
strain check in validate.ts). The heart's step 12 from its recipe: 0.0123 to 0.0058 (8.3 layers), parting by 0.0005;
5.5 s to make. Its entry is 0.0065. collisions.test.ts's coarse look at the heart (every tenth, over 0.005) leaves
out folds bent on the way, as it left out the crane's: bent, the heart is 0.0051 at a tenth of the way, where rigid
paper was 0.0043, though half as deep at its deepest. No other model's files change.

### 2. Still paper found to within a few layers

In `solveBentWay`, a corner that stays put and a face that doesn't move are judged to within a few layers' gap
(`SLACK` in src/fold/animate/types.ts, 20 layers, the slack the animator already allows stacked faces as they're
numbered again), not 1e-6. Then the white triangles, the boat's front strip end and the paper around them count as
still paper near the corner, which may bend. Small, but it touches every fold already bent on the way (the
crane's neck, tail and head, the fox's tail, the penguin's head, the swallow's second wing, the pinwheel's squashes,
and wherever `squashEnd` is given `bent`): each is solved again and looked at, and if any gets worse, the new judging is asked for by the fold (`BentWay.still: 'loose'`) rather than
made the default.

✅ Done 2 December 2026, as an option. Made the default, five of the six other models bent on the way went deeper as
they play: the pinwheel's squashes from 3.1 and 4.7 layers to 10.6 and 8.7, the fox's tail from 4.8 to 9.6, the
penguin's head from 4.9 to 7.0, the crane's neck from 5.2 to 5.8 and the swallow's second wing from 5.2 to 5.3. So a
fold asks for it: `BentWay.still: 'loose'` (checked in ops.ts's `bentWayOf`). For the heart it does nothing at the
usual `near` (0.08: the white triangles lie further from the corner than that), and at 0.15 and 0.25 judged exactly
nothing changes either, as no corner is found. Judged loosely, 0.15 takes it from 9.2 layers to 8.4 and 0.25 to 7.6
(from its file). The heart's step 12 now has `{ near: 0.25, still: 'loose' }`: from its recipe 0.0058 to 0.0051
(7.3 layers), parting by 0.0003; 18 s to make rather than 5.5. Its entry is 0.0055. No other model's files change.

### 3. Paper that changes sides

The heart of it, in src/fold/bend/solver.ts. For a pair (point, triangle) that the step's start and end stack on
opposite sides, there's no side to keep: such a point has to go round the triangle's edge. So:

- `bentWay`'s `side` gives `undefined` (go by where it is) for a point and a triangle that the frame before stacks
  one way and `end` the other, worked out from both frames' layers as it's worked out from `end`'s now;
- `nearPairs` forgets the side it saw for a pair once the point is clear of the triangle's footprint (further out
  past its edges than the gap), so a point that has gone round the edge is held on its new side from then on, and
  one that hasn't is held on its old side. A point can only change sides of a triangle by going round its edge;
  then it never passes through it.

Engaged only for pairs whose sides change, which no step bent now should have (to check first: a reverse fold's
point ends between layers it starts beside), so every bend solved today solves the same:
the test that each model's `.fold` file matches its recipe checks that. Medium, with the most risk: the bend solver's
determinism (docs/bending-plan.md) must hold.

**Tried 2 December 2026, and taken out again.** Built as above: `BendProblem.changes`, a pair whose point lies over
or under the triangle (within 20 layers of its plane) at both ends of the step but on opposite sides, given no side
and forgotten by `nearPairs` once the point isn't near. It engaged (the heart: 455 of 16 490 pairs looked at, 254
points; the boat's step 8: 317 pairs), and didn't help:

| | Heart, step 12 (recipe) | Boat, step 8 (file) |
|---|---|---|
| Sides kept, as now | 7.3 layers, parting 0.4 | 7.9 layers, parting 12.9 |
| Sides free to change | 7.7 layers, parting 0.4 | 7.6 layers, parting 13.8 |

The white triangles moved no more than 4.1 layers; the point went through them anyway. Two reasons:

- **Contacts keep corners out of faces, not edges out of each other.** What's left is the white triangle's edges cutting
  through the point's faces (and the other way), which no point–triangle pair sees, kept side or not.
- **The point is inside a fold, not under a flap.** The white triangle (face 0 of the step's frame, layer 4) is folded
  over at its diagonal crease, from (−⅜, −⅛) to (−¼, −¼) on the table, onto the paper beneath it (face 1, layer 0),
  and the top point lies in between (layers 2 and 3), its hinge running through that crease's end. So it can't slide
  out past an edge: the triangle has to open about its crease, by as much as the point turns while it's under it, up
  to a right angle, and the triangle is joined along its other crease to the paper beside it (face 3), which then has
  to bend a long way too. Real paper does: hands lift the triangle, fold the point down, and lay the triangle back.

So the sides alone gain nothing, and step 4 as written (the flap lifted by a layer or so) is far too little for the
heart. What it needs is the triangle led open about its own crease and closed again as the point passes, the paper
beside it bending to follow: a guided path planned for the flap, as the boat's opening is planned (src/models/recipes/boat-opening.ts),
rather than a nudge. That, or the recipe shows what hands do, in steps of its own.

**Both looked at, 2 December 2026; neither works.**

- *Steps of its own* (lift the white triangles, fold the top down, lay them back): the white triangle is the tip of
  the white corner flap (folded up at step 5) lying on the point, folded over at step 10's crease. It's joined to the
  paper below along that crease and to the point along the corner flap's crease. Unfolding it alone along step 10's
  crease is refused (`layersJoined`: it would tear from the point). Unfolding all of step 10's paper on that side
  opens part of the point too, and the top then folds down as a different shape. As flat folds, there's no lifting it.
- *Rigid paper about the corner* (as `vertexFold` does for a squash's four panels): before step 12, four creases meet
  at the corner, (−⅜, −⅛) on the sheet, at right angles (rays at ±45° and ±135°), the white triangle the quarter
  between 135° and 225°; step 12 adds two more (at −90° and 0°, the hinge), and the point swings up as one wedge
  (−90° to 0°, two layers folded on each other at −45°). The white triangle's only edges at the corner are its two
  creases, at right angles, and its third edge is the sheet's own (u = −½). To get out of the wedge's way it would
  have to turn about both creases at once, which rigid paper can only do if the paper beyond each turns with it: the
  big white flap beyond one (held all round), the paper beyond the other (held by a crease further out). Neither can.
  No rigid motion lets the point out: the triangle has to bend.

So the heart stays at 7.3 layers (0.8 mm, around a tenth of the way through the step), on `GRAZES` at 0.0055, until
bending can open a flap along a planned path, with the edges of bending paper kept out of each other as well as its
corners out of faces.

**3 December 2026:** the edges of bending paper can now be kept out of each other (`bent: { edges: true }`, see
src/fold/bend/edges.ts), and a flap was led open along a planned path and laid back. Neither helped the heart (0.0061
with edges, 0.0096 at best with the triangles lifted): lifting the triangle about its diagonal drags its other crease
up, and the paper beyond it, meshed and guided as still paper, crumples through the layer beneath and doesn't come
back. That paper would need a path of its own too.

**5 December 2026:** where the heart's step 12 grazes, from its file: 7.3 layers at 0.1 of the way, 6.5 at 0.15 and 5.1
at 0.9675, each between two bent frames (16 of them, a sixteenth apart), the frames themselves at 4.8 layers or less.
So the frames were packed closer together towards the start and end (each placed at x − a·sin(2πx)/2π along the rigid
motion, or a cosine's way), to shorten the stretches where each small triangle moves on its own. Every way went deeper:
a cosine's way through 12, 16 or 24 frames 0.0055, 0.0056 and 0.0061 (grazing in the middle, now the frames are
furthest apart there); a = 0.5 through 16 or 24, 0.0055 and 0.0057; a = 0.3 through 20, 0.0055. Taken out.

### 4. Lifting the flap aside

With the sides free, the flap still has to get out of the way: unguided it floats off, and held loosely it doesn't
move. The guides should lead it aside as hands do. For still paper the rigid motion passes through, found as
`withWayMade` (src/fold/animate/make-way.ts) finds paper in the way, from `crossingAt` along the rigid motion:

- its guide path rises off where it lies, along its normal, by the moving paper's thickness and a gap, from just
  before the rigid motion first reaches it to just after it's past, and comes back down (`OPEN` and `smooth` as
  `tilted` has them), highest at its free edge and nothing at the creases that join it to paper staying put;
- the rest of the still paper's guides stay as they are, so it ends where it lands.

That's makeWay's tilt for joined paper, carried out by bending instead of a rigid turn. Medium.

### 5. The boat

With step 2, faces 0 to 3 of the boat's step 8 count as still. The pair going through is the front strip's end
(face 1) and the back strip's end coming up past it (face 4), whose sides change over the step: steps 3 and 4 apply.
The boat's step 13 (14.2 layers, all through the step: its 12-layer stack, about a hundred pairs) is a different
graze and isn't helped, so the boat stays listed for that. The boat takes about 46 s more to make, against 5 s now.

**Tried 2 December 2026, with step 2 only** (step 8 made again from the recipe, looked at as the checks look):

| Bent | Step 8 | Parting | To make |
|---|---|---|---|
| Rigid, as now | 16.3 layers | 0.0003 | 9 s |
| `{}` | 7.7 layers, at 0.84 | 0.0088 | 80 s |
| `{ still: 'loose' }`, `near` 0.08 or 0.15 | 19.7 layers, at 0.41 | 0.0025 | 78 s |
| `{ still: 'loose', near: 0.3 }` | 7.9 layers, at 0.85 | 0.0023 | 88 s |

Judged loosely, every face counts as still near the corner, and a small region bends worse than rigid paper. What's
left, bent, is the two strip ends (the front's and back's, at the same place on the sheet either side of v = 0)
cutting into each other, corner through face by up to 12 layers: they start stacked one way and end the other, the
case step 3 freed the sides for, which didn't help. Not taken.

**5 December 2026, later:** still paper in the moving paper's way allowed to bend wherever it is, not only within `near`
of the corner (each face the rigid motion takes paper through, every twentieth of the way). For the boat's step 8 it
changes nothing: every one of its 12 faces already counts as moving (faces 0 to 3 shift by their layers), so all of
it is meshed and bends already (0.0054 over 16 or 24 frames, 0.0053 with edges kept apart, against 0.0054 now). What
goes through is the strip ends that start stacked one way and end the other, which bending as the solver has it
doesn't find its way round. Taken out.

## Done when

- The heart's step 12 and the boat's step 8 are under `GRAZE` (5 layers): the heart off `GRAZES`, the boat's entry
  down to its steps 13 and 14.
- Each bent step lands within a few layers of its flat frame (as the reverse folds do), so nothing jumps as the
  viewer swaps to the flat frame at rest, and parts by no more than `TEAR`.
- No other model's files change (`npm run models`, then `git status`), unless one of the folds already bent gets
  better, and the whole suite passes (`npm test`).
- The clip report (`npm run clip-report -- heart boat --playing`) agrees.

## Order

| # | Work | Size |
|---|---|---|
| 1 | ✅ `bent` for plain folds; the heart's entry down to what it measures (0.0065) | Small |
| 2 | ✅ Still paper and corners judged to within `SLACK`, as an option (`still: 'loose'`); the heart's entry 0.0055 | Small |
| 3 | ✗ Sides that change: tried, no gain (heart 7.3 to 7.7 layers, boat 7.9 to 7.6), taken out | Medium |
| 4 | ✗ Lift-aside guides: tried 3 December 2026 with edges kept apart too, the white triangles turned 60° and 100° about their diagonal creases before the fold starts and laid back after (0.0096 to 0.0114, worse); the paper beside each triangle crumples as it's dragged up. Taken out (docs/clipping-plan.md, Progress) | Medium |
| 5 | ✅ The boat's step 8 bent (4 December 2026), plainly: judged loosely (2) it went deeper, 0.0138, and 3 and 4 had failed. Over 24 frames, 0.0114 to 0.0054, parting by 0.0032 as it plays (0.0088 over 16) | Small |

Steps 1 and 2 are worth having even if 3 and 4 fail: the heart's entry halves.

## What it doesn't cover

- **The planes' wing hinges** (the navy plane 2.2 mm apart at rest, the fast glider 1.5 mm): the body stands on top
  of the thicker wing because each wing layer runs right to the hinge line, under the body's layers on its side.
  Joining them up needs each layer creased a little further out than the one inside it (creep), not bending on the
  way, and faces may not be drawn any size but their own (`sameShape` in src/fold/validate.ts, to 1e-6). Looked at
  2 December 2026: the layers are in the right order for it (each higher wing layer is joined to a body layer
  further out on its side, but for two pairs), so creep would close it without new crossings.
- **The swan's neck** (a closed tube, docs/clipping-plan.md) and the other reverse folds still listed.
