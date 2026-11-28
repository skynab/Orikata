import { useEffect, useRef, useState } from 'react';

/** A press, as the hold reads it: which button, and where (for how far the pointer wanders). */
interface Press {
  button: number;
  clientX: number;
  clientY: number;
}

/**
 * Press and hold: a press held down for `ms` calls `onHold`, and the click that ends it is then ignored (see
 * `wasHeld`); a quicker press is a plain click. Letting go, or the pointer leaving or wandering further than `slop`
 * pixels (a drag), ends a press before it becomes a hold. `holding` is true while a press counts towards one, for a
 * button that fills up as it's held. Shared by the step bar's hold-to-act buttons and the view cube.
 */
export function useHold(ms: number, onHold: () => void, { slop = Infinity }: { slop?: number } = {}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef(0);
  // Set when a press became a hold, so the click that ends it doesn't also act.
  const held = useRef(false);
  const ending = useRef<(() => void) | null>(null);
  const act = useRef(onHold);
  act.current = onHold;

  const end = () => {
    clearTimeout(timer.current);
    setHolding(false);
    ending.current?.();
    ending.current = null;
    // Forget the hold once the click it makes (if any) has been and gone: what's under the pointer can change
    // as it acts, so the release may not count as a click at all.
    if (held.current) setTimeout(() => (held.current = false));
  };
  useEffect(() => () => {
    clearTimeout(timer.current);
    ending.current?.();
  }, []);

  /** Starts a press: only with the main button, and only if `canStart`. */
  const press = (e: Press, canStart = true) => {
    held.current = false;
    if (e.button !== 0 || !canStart) return;
    end();
    held.current = false;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      held.current = true;
      setHolding(false);
      act.current();
    }, ms);
    const move = (m: PointerEvent) => Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > slop && end();
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    if (slop < Infinity) window.addEventListener('pointermove', move);
    ending.current = () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('pointermove', move);
    };
  };

  /** Whether the click now arriving ends a hold (and so shouldn't act). */
  const wasHeld = () => {
    const was = held.current;
    held.current = false;
    return was;
  };

  return {
    holding,
    press,
    end,
    wasHeld,
    /** For a button: pressed with the pointer, ended by it leaving; no menu from a long press. */
    buttonProps: {
      onPointerLeave: end,
      onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
    },
  };
}
