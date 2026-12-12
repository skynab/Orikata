import { Vector3 } from 'three';
import { LAYER_GAP } from '../frames';
import type { Vec2, Vec3 } from '../types';

/**
 * What a step's animation is made of: each face's track through it, the screw motions moving them, and the
 * transition as a whole (see index.ts).
 */

export interface FaceTrack {
  /** Corners on the unfolded sheet. */
  paper: Vec2[];
  /** Corners in 3D before and after the step. */
  before: Vec3[];
  after: Vec3[];
  /** Index into Transition.motions. Faces that move together share one. */
  motion: number;
}

export interface Motion {
  axis: Vector3;
  /** Radians. 0 means a straight slide by `shift`. */
  angle: number;
  /** A point on the turning axis. */
  pivot: Vector3;
  /** Slide along the axis (or the whole move, when there's no turn). */
  shift: Vector3;
  /** How far to raise the paper mid-move so nothing swings through the table, as when turning it over. The same for every group in a step. */
  lift: number;
  /**
   * How far a stack turning about a crease eases away from it mid-turn. A stack folding over turns about its
   * middle, so its lower layers would swing into the paper they hinge from by up to the stack's thickness;
   * real paper wraps round instead.
   */
  ease?: Vector3;
}

export interface Transition {
  faces: FaceTrack[];
  motions: Motion[];
  /**
   * For a step that passes through other frames on its way: a transition for each stretch, played one after
   * another, and for each stretch which of its faces each face of the step's final frame comes from.
   */
  path?: { parts: Transition[]; ancestors: number[][] };
  /**
   * Hinged motion, used when part of the paper stays still: each face turns about its crease with the face it
   * hangs from (`parent`, or -1 for paper that stays still), by its share of `angle`, so faces stay joined
   * at their creases all the way and follow the folds rather than cutting across. Faces that aren't hinged to
   * anything (-2) use their own motion. `order` lists faces parents first. Paper staying still slides by
   * `shift` (its layers renumbered); `fix` is how far each face's corners are from where they land, made up
   * on the way; with `stagger`, creases nearer the still paper fold first (or, below 0, last). `turns`, when the
   * creases fold in step (see `inStep`): each face's angle at evenly spaced points through the step.
   */
  hinges?: {
    parent: number[];
    at: Vec3[];
    dir: Vec3[];
    angle: number[];
    order: number[];
    lift: number;
    shift: Vec3[];
    fix?: Vec3[][];
    stagger?: number;
    turns?: number[][];
  };
  /**
   * Paper that gets out of the way, as when tucking a point under another unit: a separate piece of paper
   * the moving paper would pass through tilts up about a line on the table first (`lifted` faces, turning by
   * `angle` about `axis` through `pivot`), the step plays while it's up, and it comes back down after.
   */
  makeWay?: { lifted: boolean[]; pivot: Vec3; axis: Vec3; angle: number };
  /**
   * Into paper that bends (a frame with soft edges): each face makes its own screw motion from where it was to
   * where it ends up (`moves`), then every corner is put where the faces sharing its vertex (`vertices`,
   * the end frame's) place it on average, so the small triangles of bending paper stay joined. The frames a
   * bend passes through are close together, so they barely disagree.
   */
  blend?: { moves: Motion[]; vertices: number[][] };
  /** Poses worked out some other way than by motions, as each copy of a unit folding as the first one did. */
  replay?: (s: number) => Vec3[][];
  /**
   * A step played from its end back to its start (see `unfoldingBackwards`), and each face's face in it; or, for a
   * fold bent on the way (its faces the triangles of bent paper, finer than these), for each corner of each face the
   * triangle its paper lies in, the face set rigidly where they put its corners.
   */
  backwards?: { t: Transition; ancestors: number[] } | { t: Transition; corners: number[][] };
  /** Faces of separate paper that stay on the table while the rest lifts off it (see Motion.lift). */
  grounded?: boolean[];
  /**
   * The other ways the paper could move that `moving` weighed (each face its own way, hinged at each pace, creases
   * in step, a squash as rigid paper folds it), worked out when asked: judged as drawn if the way chosen jumps
   * (see `stoodFirst`).
   */
  others?: () => Transition[];
  /**
   * When each face finishes its move (0–1): faces ending lower in the stack land first, so paper settles
   * bottom layer first, as it does by hand, instead of a lower layer coming down through upper ones.
   */
  landing?: number[];
  /**
   * Drawn as the motions or `replay` place it, not joined up or held apart as it plays (see `fixesFor`): paper pressed
   * flat (`settle`), each corner going straight down to where it's pressed, which stays joined and in order as it is.
   */
  asIs?: boolean;
}

export const SAME = 1e-4;
/** How far stacked faces can shift as their layers are renumbered (a few gaps between layers). */
export const SLACK = 20 * LAYER_GAP;
