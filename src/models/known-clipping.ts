import { BREAK } from '../fold/breaks';
import { REST } from '../fold/collisions';

/**
 * How deep paper may pass through paper, and how far joined paper may come apart, in the built-in models, and the
 * models known to go further: checked by model-checks.ts, and by `npm run models` where a step comes to rest. Each
 * model listed shows as paper poking through paper, or parting, somewhere: to be fixed, not added to. `npm run
 * clip-report` says where.
 */
export { REST };

/**
 * How deep paper may pass through paper as a model plays (a sheet's width is 1, a layer 0.0007): five layers, half a
 * millimetre on a 15 cm sheet (from seven on 20 November 2026, the steps between listed below).
 */
export const GRAZE = 0.0035;
/**
 * The steps known to go deeper, by model and step (1-based), each a little over what it was measured at, looking
 * every hundredth of the way through (last on 27 November 2026, when the checks first looked step by step and that
 * closely: until then a model's entry covered all its steps, hiding the boat's first squash, the whale's tail and
 * the frog's legs behind other steps, and samples every tenth stepped over grazes peaking between them). Bent
 * steps are left to the bending checks: the viewer draws bent paper in its stacking order where layers meet.
 */
export const GRAZES: Record<string, Record<number, number>> = {
  // Its squash-and-petal folds, joined up all the way (see collisions.test.ts).
  lily: { 22: 0.007, 25: 0.006, 28: 0.011, 31: 0.008 },
  // Pulling up the neck: with rigid paper its body is a closed tube (PLAN.md, milestone 13).
  swan: { 13: 0.014 },
  // Turning the tail up, an outside reverse fold: its lower layers go over the top with the rest, and come down
  // through the body to their place beneath it (docs/clipping-plan.md). (Opening the fins, and the dolphin's, came
  // off on 28 November 2026: the lower fin turned up from inside the body, and now turns down.)
  whale: { 21: 0.0075 },
  // Lifting the front legs against the other front quarter, turning out the back legs, and bending the legs
  // (docs/origami-me-plan.md). The leg lifts (44–46) are played bent on the way (`bent`, see fold/bend/reverse.ts)
  // since 4 December 2026, the layers near the corner giving way instead of the point cutting through them: from
  // 0.0094–0.0107 to 0.0053–0.0073, the joins holding better too (a back lift's widest parting from 0.0043 to under
  // a layer). The first front leg (43) is left rigid: it lifts against open paper, shallow enough to stay off the
  // list, and bent it would go deeper (0.0025 to 0.0048). Later the same day the back lifts (45, 46) and the front
  // knees (47, 48) came to bend through 12 frames with their edges kept apart (bend/edges.ts): 0.0053 to 0.0041,
  // 0.0072 to 0.0049, and the knees 0.0094 rigid to 0.0077 and 0.0054 (once the crossings check compared only faces
  // whose boxes meet: before, the knees' frames took it over its 90 s budget with the other tests running). The back
  // knees (49, 50) stay rigid: bent the same way they go hardly shallower (0.0066 to 0.0063, 0.0058 as it was), and
  // solving seven bent steps took folding the frog again from its file over its 420 s budget with the other tests
  // running (10 minutes), and the whole suite from 20 minutes to 36.
  frog: { 44: 0.006, 45: 0.0045, 46: 0.0052, 47: 0.008, 48: 0.0058, 49: 0.0075, 50: 0.006 },
  // Raising the walls: riding layers sit a little off the faces they ride on. Halfway up, the end flaps' corners
  // pass through the corners' ears below them, eight layers thick since they were stacked apart (27 November 2026,
  // from 0.008, when they lay on one another, no thickness at all, and showed through each other at rest).
  'masu-shallow-lid': { 30: 0.011 },
  // Pressing it flat, and joining the ends: links set on a ring dip into each other where they cross, as they go
  // round (0.0497 until 4 December 2026, when each link came to bend across its middle on the ring, so links lie flat
  // on each other where they overlap; but for the corners a bend line at 45° across a link cuts off its overlaps).
  // (Adding the last links, step 13, came off on 28 November 2026, joined up as it plays now that `joinFixes` can.)
  // Pressing it flat went 0.0223 deep until 5 December 2026, when it came to play straight down (`pressed` in
  // animate/transition.ts), and joining the ends 0.0317 until the chain came to curl up along its length (`curl`,
  // `curling` in assemble.ts): what's left is where each comes to rest, links pressed through each other (`RESTS`),
  // and the first link meeting the last as the ring closes.
  'rainbow-chain': { 14: 0.0042, 15: 0.0062 },
  // The first squash, tucking one end of the strip under the other: the back end reaches past the diagonal the
  // back triangle turns about, which runs through where the ends overlap (docs/clipping-plan.md, Progress); bent on
  // the way since 4 December 2026, from 0.0114 to 0.0054. The second squash, its twelve layers grazing as they turn
  // (docs/bending-plan.md, step 7), and pulling it out into a boat, for a moment as it starts.
  boat: { 8: 0.006, 13: 0.0105, 14: 0.004 },
  // Reverse folds, their points tucked in between the flap's halves (November 2026): the point turns as one and
  // settles in between, through about half the stack. Real paper bends a little to open the flap; rigid paper
  // can't without opening it right out (docs/next-tasks-plan.md). Played bent on the way (`bent`, see
  // fold/bend/reverse.ts), most don't. The crane's neck came off on 3 December 2026, its edges kept out of each other
  // too (0.0037 to 0.0032: see bend/edges.ts), and the swallow's second wing on 4 December, through 12 frames with its
  // edges kept apart (0.0037 to 0.0030).
  horse: { 30: 0.008, 31: 0.008 }, // The tail and head, through the neck's stack (whatever the head's angle).
  // Folding the top down: the white side triangles lie on the point it turns up through as it starts. Bent on the way
  // since 2 December 2026 (0.0123 to 0.0051, the paper round the triangles bending too); off when they can lift aside
  // (docs/lift-aside-plan.md).
  heart: { 12: 0.0055 },
  // (The seal came off on 2 December 2026: folded in half behind, its flaps outside the body as origami.me's diagrams
  // have them, and its neck and tail bent on the way.)
  // (The folds lesson came off on 11 December 2026: its open sink bent on the way, and opened out again unbending, 2.6
  // layers each, from 5.9. Its crimp, 0.025 until 26 November 2026, plays its two reverse folds in turn.)
  // (The jumping frog came off on 11 December 2026, both its steps bent on the way. Folding the sides in, a tuck: the
  // front legs stand out from the head at 30°, so the sides fold up through the legs' corners, which lie on them, and
  // then settle in under them (6.0 layers); bent along the same way, the legs' corners give way (4.9). Opening out the
  // bottom, a squash: the side flaps' layers either side of the bottom fold met at its outer corner (5.3); bent, 4.8.)
  // (The chrysanthemum's pinwheel unit's squashes came off on 2 December 2026, bent on the way as the pinwheel's are,
  // its five copies replaying the bent paper triangle by triangle: followed face by face, they came apart by half a
  // sheet.)
};

/**
 * The models known to go deeper at rest, each a little over what it was measured at (on 15 November 2026), and
 * where. Each shows as the inside of one piece of paper poking out through another: to be fixed, not added to. The
 * kusudama, T-rex, squirrel and chrysanthemum, 4 to 10 mm through on a 15 cm sheet, came off it the same day; the
 * 3D fox and butterfly on 20 November, and the pirate hat the same day.
 */
export const RESTS: Record<string, number> = {
  // Pressing it flat and joining the ends: links dip into each other where they cross, 6 layers at each joint round the
  // ring, the corners of their overlaps cut off by each link's bend (from 0.017, rigid links, on 4 December 2026).
  'rainbow-chain': 0.0047,
  'masu-shallow-lid': 0.0022, // Raising and locking the walls: at the inside corners, flaps run out to the corner's line, into the other wall's inner layers.
};

/**
 * How far joined paper may come apart as a model plays, beyond what's apart at a step's ends anyway (the gaps
 * between layers at a fold, paper riding on paper, a cut's two sides): about the thickness of a 14-layer stack,
 * 1.5 mm on a 15 cm sheet. The boat's small diamond once tore by twelve times that, unseen by the checks above.
 */
export const TEAR = 0.01;
/**
 * The models known to come further apart, each a little over what it was measured at, and where. None from
 * 11 November 2026, when the lily, seal, frog and fox were joined up all the way (docs/next-tasks-plan.md), until
 * the checks looked at the last fortieth of each step.
 */
export const TEARS: Record<string, number> = {
  // Found looking at the last fortieth of each step (20 November 2026), where the joins can let go of paper held
  // the way it started, so it jumps into place (docs/clipping-plan.md). (The chrysanthemum's squashes, 0.013, came
  // off on 2 December 2026, bent on the way. The rainbow chain's ends, joined, 0.043, came off on 4 December 2026,
  // when the checks first looked at models as the viewer reads them from their files: so played, they part by 0.0017.)
  lily: 0.018, // The petal folds, stood up first so they no longer snap down at the end: apart a little on the way.
};

/**
 * How far joined paper may be apart where a step comes to rest, as the viewer draws it, other than stacked layers'
 * gaps at a fold (see fold/breaks.ts): as far as `TEAR`. Until 27 November 2026 nothing looked, and the king bee's
 * body stood 6 mm clear of its wings once they opened, every plane's a little (see `between` in fold/shape.ts).
 */
export { BREAK };
/**
 * The models known to come further apart at rest, each a little over what it was measured at (on 27 November 2026),
 * and where. Each shows as paper floating off the paper it's folded from: to be fixed, not added to. `npm run
 * break-report` says where.
 */
export const BREAKS: Record<string, number> = {
  // Opening the wings: the body stands on its wings, as thick as the thicker, its layers either side of the hinge,
  // but the wings are many layers thick there, and their bottom layers are joined to the body's foot. (The wing
  // turned over once counted the body's own layers too, which it wrapped round flat: the fast glider 4.1 mm apart,
  // and the kestrel 1.6 mm, off the list since, both on 28 November 2026. The fast glider came off on 12 December
  // 2026: at its tail, one layer a side, the body's two layers stood 10.5 and 11.5 layers out on one side of the
  // hinge, packed from the stack's bottom, 14.6 layers off the tailplane; each side is packed out from the hinge now,
  // so they stand beside it, as the plain sheet next to them does: see `standing` in fold/shape.ts. The navy plane's two
  // layers that had sunk that way came 8 layers nearer the hinge the same day, its widest gap 20.7 layers to 20.0.)
  'navy-plane': 0.0145,
  // (The seal's upper flipper, 1.7 mm off, came off on 2 December 2026: it lay inside the body, under its outer layer,
  // and stood on that layer to turn up. Folded in half behind, as origami.me's diagrams have it, its flaps lie
  // outside. The dolphin's and whale's lower fins turned up through the body until 28 November 2026.)
  // (The lily's petals, curled out, 1.8 mm off where they're hinged, came off on 4 December 2026: they opened on a line
  // short of the ends of slivers lying over them, so each stood up on top of those. The dragon's wings, spread the
  // same way, came off on 28 November 2026: their ribs, beyond a wing standing up, now stand off as the wing does.)
  // (The rainbow chain came off on 5 December 2026. Pressed flat, its first link's top half tilts 2.57° up over the
  // next link's half while its bottom half lies flat, a hair past the 2.56° within which the viewer drew the bend
  // round a fold, so its closed end showed 1.6 mm open. The viewer now draws it within 3.6°: see `PARALLEL` in
  // fold/breaks.ts.)
};

/**
 * The steps (1-based) known to have paper lying right on other paper, no gap between, as each comes to rest: the
 * paper underneath shows through the paper on top, its crease lines or its other side, from close up as from far
 * off (see viewer/depth.ts). Found 27 November 2026, when the check first looked, in ten models; to be fixed, not
 * added to. Paper a layer's gap apart stays hidden from as far off as the camera goes. The same day all ten were
 * fixed: the pop-ups' pleats pressed back to back now stand half a layer off each other (`radial`), the masu boxes'
 * corner ears lie in order on their walls (`restack` in fold/shape.ts), the king bee's second wingtip stands its
 * layers apart along their way up, and the rainbow chain's links, pressed flat, lie a layer apart (fold/settle.ts).
 */
export const SHOWING: Record<string, number[]> = {};
