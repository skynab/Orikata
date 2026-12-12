/**
 * Animating one step: every face of the new frame moves rigidly from where its paper was in the old frame
 * to where it is now. Faces are never stretched, so the paper keeps its shape mid-fold.
 *
 * Each move is a screw motion: a turn about an axis plus a slide along it. A plain fold is a pure turn
 * about the crease, so faces on either side of a crease stay joined all the way through. When part of the
 * paper stays still, faces can instead hang from it crease by crease (hinged), which follows compound folds
 * better, the creases folding in step where turning each at its own rate would pull the paper apart; a step
 * uses whichever passes less paper through other paper. Half turns go the way round that crosses least,
 * stacked layers turning together go together, and the whole model lifts off the table
 * rather than one part rising through the rest. Paper has some thickness to allow for: a stack folding over
 * eases off its crease, hinged layers settle into their new place on the way, and the creases of a compound
 * fold can fold one after another. A separate piece of paper in the way (tucking a point under another
 * unit) is lifted out of it while the step plays, and a compound fold can play in stages, its flap stood up
 * about its hinge before it's squashed.
 */

export type { FaceTrack, Motion, Transition } from './types';
export { transition, transitionBetween } from './transition';
export { playedTo, stepTransition, transitionVia, tuckPath } from './steps';
export { fixedPose, partedBy, poseAt, together } from './pose';
export { affine, move, stepBound } from './motion';
