import { framesOf } from '../frames';
import { applyOp, bentOnTheWay, lastFold, reopened } from '../ops';
import type { FoldFrame, OrigamiModel } from '../types';
import { comingIn, copies, foldedLikeTheFirst, pressed, transition, transitionBetween, within } from './transition';
import type { Transition } from './types';

/**
 * A model's steps as transitions: each step from the frame before, unfolding played backwards, paper tucked over,
 * and copies folded as the first one was.
 */

/** Step k's animation (k from 1): straight from the frame before, or through the frames it passes on its way. */
export function stepTransition(model: OrigamiModel, k: number): Transition {
  const frames = framesOf(model);
  const op = model.steps[k - 1].op;
  if (op && copies(op)) return foldedLikeTheFirst(model, k, op);
  if (op?.op === 'assemble' && !op.straight && op.pieces.some((p) => p.pose)) return comingIn(model, k, op);
  if (op?.op === 'settle') return pressed(frames[k - 1], frames[k]);
  // A fold bent on the way (bend/reverse.ts) plays through its bent frames to the last, the paper as it lands: played
  // on into its flat frame, each face would move as one of the triangles it came from, unbent. It rests on the flat
  // frame, the next step starting from there. A tuck bent on the way too: its bent frames follow the way it's tucked
  // in (`tuckPath`), so they're how it plays.
  if (bentOnTheWay(op) && model.steps[k - 1].via?.length) {
    const t = transitionVia([frames[k - 1], ...model.steps[k - 1].via!]);
    // Each triangle moves on its own from frame to frame, its corners not drawn together with its neighbours'. Into
    // the first, they start where their faces lay, a layer's gap apart for each layer between them, and drawn
    // together, small triangles across a fold several layers thick would stretch by a third on the way; between the
    // others, the point's small ones turning fast stretch by a tenth. On their own, they part by less than a few
    // layers for a moment, which doesn't show.
    t.path?.parts.forEach((part, j) => {
      if (!part.blend) return;
      let n = 0;
      t.path!.parts[j] = { ...part, blend: { ...part.blend, vertices: part.blend.vertices.map((face) => face.map(() => n++)) } };
    });
    return t;
  }
  const over = tuckedOver(model, k);
  if (over) return tuckPath(frames[k - 1], over, frames[k])!;
  if (!model.steps[k - 1].via?.length) return transitionBetween(frames[k - 1], frames[k]);
  const t = transitionVia([frames[k - 1], ...(model.steps[k - 1].via ?? []), frames[k]]);
  return t.path ? unfoldingBackwards(model, k, t) : t;
}

/**
 * Opening several folds at once (unfolding back to an earlier step) undoes them one at a time, each stretch
 * undoing one step still folded. Each plays that step's own animation backwards, as paper unfolds the way it
 * was folded: a collapse or petal fold opens as neatly as it closed, rather than each piece making its own way.
 */
function unfoldingBackwards(model: OrigamiModel, k: number, t: Transition): Transition {
  const step = model.steps[k - 1];
  if (step.op?.op !== 'unfold' || !t.path) return t;
  const before = model.steps.slice(0, k - 1);
  const to = step.op.to ?? lastFold(before);
  if (to === null) return t;
  // The frames the step passes through, by the step each one is placed like, latest first.
  const skip = reopened(before);
  const passes = [k - 1];
  for (let j = k - 2; j > to; j--) if (!skip.has(j)) passes.push(j);
  passes.push(to);
  if (passes.length !== t.path.parts.length + 1) return t;
  const frames = framesOf(model);
  const parts = t.path.parts.map((part, j) => {
    // Step a, played from its end back to its start: the steps between it and b were opened again already, so
    // the paper lies before step a as it does at b. Each face here is a piece of one of step a's faces.
    const a = passes[j];
    if (a < 1) return part;
    // A fold bent on the way plays through its bent frames' triangles, finer than the faces this part has: each face
    // is set rigidly where the triangles its corners lie in put them, so the paper unbends as it bent. Followed as
    // though the triangles were its faces, the paper went to triangles numbered as its faces were, anywhere on the
    // sheet (0.042 through itself); unfolded straight, it takes the way rigid paper folds: the folds lesson's open
    // sink opened 6.0 layers through itself, against 2.6 (its faces within 0.0006 of their triangles, December 2026).
    const forward = stepTransition(model, a);
    if (bentOnTheWay(model.steps[a - 1].op) && model.steps[a - 1].via?.length)
      return { ...part, backwards: { t: forward, corners: part.faces.map((f) => f.paper.map((p) => within(forward.faces, p))) } };
    const ancestors = part.faces.map((_, f) => {
      let i = f;
      for (let kk = k - 1; kk > a; kk--) i = frames[kk].faces_parent?.[i] ?? i;
      return i;
    });
    return ancestors.every((i) => i < forward.faces.length) ? { ...part, backwards: { t: forward, ancestors } } : part;
  });
  return { ...t, path: { ...t.path, parts } };
}

/**
 * For a step that tucks paper into a pocket: the same folds with the paper landing on top of the pocket
 * instead. The step plays through it, folding the point over and then settling it in between the pocket's
 * layers, so the paper it tucks into stays where it is rather than lifting out of the way.
 */
function tuckedOver(model: OrigamiModel, k: number): FoldFrame | null {
  const op = model.steps[k - 1].op;
  if (op?.op !== 'collapse' || !op.under) return null;
  try {
    const { frame } = applyOp({ ...model, steps: model.steps.slice(0, k - 1) }, { ...op, under: undefined });
    return sameFaces(frame, model.steps[k - 1].frame) ? frame : null;
  } catch {
    return null;
  }
}

/**
 * A tuck as it plays: from `before`, folded over onto the pocket (`over`, the same folds without the tuck), then
 * settled in between its layers (`after`); null unless the two have the same faces. A tuck bent on the way follows it.
 */
export function tuckPath(before: FoldFrame, over: FoldFrame, after: FoldFrame): Transition | null {
  const same = sameFaces(over, after);
  return same ? transitionVia([before, over, { ...after, faces_parent: same }]) : null;
}

/** Each of `b`'s faces' index in `a`, matched by their corners on the sheet; undefined unless they're the same faces. */
function sameFaces(a: FoldFrame, b: FoldFrame): number[] | undefined {
  if (a.faces_vertices.length !== b.faces_vertices.length) return undefined;
  const key = (f: FoldFrame, i: number) =>
    f.faces_vertices[i]
      .map((v) => f.vertices_paper[v].map((c) => c.toFixed(6)).join(','))
      .sort()
      .join(' ');
  const at = new Map(a.faces_vertices.map((_, i) => [key(a, i), i]));
  const out = b.faces_vertices.map((_, i) => at.get(key(b, i)));
  return out.every((i) => i !== undefined) ? (out as number[]) : undefined;
}

/** `to`, its faces pointing back at `from`'s face for face if they're the same faces (see `transitionVia`), kept for the transitions' cache. */
const parted = new WeakMap<FoldFrame, WeakMap<FoldFrame, FoldFrame>>();
function partOf(from: FoldFrame, to: FoldFrame): FoldFrame {
  let byTo = parted.get(from);
  if (!byTo) parted.set(from, (byTo = new WeakMap()));
  let out = byTo.get(to);
  if (!out) {
    const same = sameFaces(from, to);
    out = same && !same.every((p, f) => (to.faces_parent?.[f] ?? f) === p) ? { ...to, faces_parent: same } : to;
    byTo.set(to, out);
  }
  return out;
}

/**
 * The paper step k's animation ends on (`stepTransition`): its frame, but for a fold bent on the way (bend/reverse.ts),
 * the last of its bent frames, the paper as it lands, which the step's faces are.
 */
export function playedTo(model: OrigamiModel, k: number): FoldFrame {
  const step = model.steps[k - 1];
  return bentOnTheWay(step.op) && step.via?.length ? step.via[step.via.length - 1] : step.frame;
}

/** How the paper gets through a list of frames, one after another, as a single step. */
export function transitionVia(given: FoldFrame[]): Transition {
  if (given.length <= 2) return transition(given[0], given.at(-1)!);
  // A frame with the same faces as the one before it is part of it face for face, whatever it says it comes from:
  // a step played as several operations in turn ends on a frame whose faces point back at the frame before the
  // step, as the step's own last frame, not at the frame it passed just before it.
  const frames = given.map((f, j) => (j ? partOf(given[j - 1], f) : f));
  const parts = frames.slice(1).map((f, j) => transition(frames[j], f));
  const last = frames.at(-1)!;
  // Each final face's ancestor in each frame, following faces_parent back from the end.
  const ancestors: number[][] = parts.map(() => []);
  last.faces_vertices.forEach((_, f) => {
    let a = f;
    for (let j = parts.length - 1; j >= 0; j--) {
      ancestors[j][f] = a;
      a = frames[j + 1].faces_parent?.[a] ?? a;
    }
  });
  // The step as a whole (where each face starts and ends, and which faces move together), from the first frame.
  const whole = transition(frames[0], { ...last, faces_parent: last.faces_vertices.map((_, f) => frames[1].faces_parent?.[ancestors[0][f]] ?? ancestors[0][f]) }, { makeWay: false });
  return { ...whole, path: { parts, ancestors } };
}
