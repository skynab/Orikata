import { useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { FirstIcon, HalfStepIcon, LockIcon, MoreIcon, NextIcon, PauseIcon, PrevIcon, ReplayIcon, ResetIcon, TableIcon } from '../app/icons';
import { usePlayback } from '../state/playback';
import { useViewer } from '../state/viewer';
import { PaperButton } from './PaperMenu';
import { useHold } from './useHold';
import { VIEWS } from './views';

/** The playback speeds, in the order the speed button goes through them. */
const SPEEDS = [1, 2, 0.5];

/** On to the next playback speed. */
export function nextSpeed() {
  const { speed, setSpeed } = usePlayback.getState();
  setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]);
}

/** A step a mark on the scrubber goes to, and what it's called. */
interface Mark {
  step: number;
  name: string;
}

/**
 * The viewer's step bar: going through the steps (first, back, replay, next, half a step, speed), the scrubber with
 * the model's sections and key points marked on it, and the view controls (the views, lock, table, paper, reset).
 * `sheet` is the model's first sheet, whose colours the Paper menu's swatches show.
 */
export function PlaybackBar({ sections, keyPoints, sheet }: { sections: Mark[]; keyPoints: Mark[]; sheet?: { front: string; back: string } }) {
  const { t } = useTranslation();
  // Narrow screens hide the view controls (Free, Top, …) until asked for.
  const [viewsOpen, setViewsOpen] = useState(false);
  const view = useViewer((s) => s.view);
  const locked = useViewer((s) => s.locked);
  const table = useViewer((s) => s.table);
  const { setView, toggleLock, toggleTable } = useViewer.getState();
  const step = usePlayback((s) => s.step);
  const total = usePlayback((s) => s.total);
  const speed = usePlayback((s) => s.speed);
  const finished = usePlayback((s) => s.total > 0 && s.pos >= s.total);
  const { back, replay, half } = usePlayback.getState();
  return (
    <footer className="bottombar playback">
      <div className="group transport">
        <FirstButton />
        <button type="button" className="icon" aria-label={t('viewer.prev')} title={t('viewer.prevTitle')} disabled={step <= 0} onClick={back}>
          <PrevIcon />
        </button>
        <button type="button" className="icon" aria-label={t('viewer.replay')} title={t('viewer.replayTitle')} disabled={!total} onClick={replay}>
          <ReplayIcon />
        </button>
        <NextButton />
        <button type="button" className="icon" aria-label={t('viewer.half')} title={t('viewer.halfTitle')} disabled={finished || !total} onClick={half}>
          <HalfStepIcon />
        </button>
        <button
          type="button"
          className="icon speed"
          aria-label={t('viewer.speed', { speed })}
          title={t('viewer.speedTitle')}
          disabled={!total}
          onClick={nextSpeed}
        >
          {speed}×
        </button>
        {/* Narrow screens only (app.css): the view controls are tucked away behind this. */}
        <button
          type="button"
          className="icon views-toggle"
          aria-label={t('viewer.viewControls')}
          title={t('viewer.viewControls')}
          aria-expanded={viewsOpen}
          aria-controls="view-controls"
          onClick={() => setViewsOpen((open) => !open)}
        >
          <MoreIcon />
        </button>
      </div>

      <Scrubber sections={sections} keyPoints={keyPoints} />

      <div className="group view-controls" id="view-controls" data-open={viewsOpen || undefined}>
        <div className="segmented" role="group" aria-label={t('viewer.view')}>
          {VIEWS.map((v, i) => (
            <button key={v.id} type="button" aria-pressed={view === v.id} title={t('viewer.viewTitle', { view: t(`views.${v.id}`), key: i + 1 })} onClick={() => setView(v.id)}>
              {t(`views.${v.id}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="icon"
          aria-label={t('viewer.lock')}
          title={t('viewer.lockTitle')}
          aria-pressed={locked}
          onClick={toggleLock}
        >
          <LockIcon />
        </button>
        <button
          type="button"
          className="icon"
          aria-label={t('viewer.table')}
          title={t('viewer.tableTitle')}
          aria-pressed={table}
          onClick={toggleTable}
        >
          <TableIcon />
        </button>
        <PaperButton sheet={sheet} />
        <ResetButton />
      </div>
    </footer>
  );
}

/** How long to hold the next-step button before it starts playing on through the steps. */
const HOLD_TO_PLAY_MS = 450;

/** Next step on a click; held down, it plays on through the steps instead, and while playing it pauses. */
function NextButton() {
  const { t } = useTranslation();
  const step = usePlayback((s) => s.step);
  const total = usePlayback((s) => s.total);
  const playing = usePlayback((s) => s.playing);
  const hold = useHold(HOLD_TO_PLAY_MS, () => usePlayback.getState().togglePlay());
  return (
    <button
      type="button"
      className="icon hold"
      aria-label={playing ? t('viewer.pause') : t('viewer.next')}
      title={playing ? t('viewer.pauseTitle') : t('viewer.nextTitle')}
      disabled={!playing && step >= total}
      onPointerDown={(e) => hold.press(e, !usePlayback.getState().playing)}
      {...hold.buttonProps}
      onClick={() => {
        if (hold.wasHeld()) return;
        const playback = usePlayback.getState();
        if (playback.playing) playback.togglePlay();
        else playback.goTo(playback.step + 1);
      }}
    >
      {playing ? <PauseIcon /> : <NextIcon />}
    </button>
  );
}

/** How long to hold the first-step button before it goes back to the start. */
const HOLD_TO_START_MS = 700;

/**
 * Back to the first step, but only once held down (filling up as it is), so a stray tap doesn't lose someone's
 * place. From the keyboard it goes straight there: Enter or Space on it, or Home, are hard to press by accident.
 */
function FirstButton() {
  const { t } = useTranslation();
  const step = usePlayback((s) => s.step);
  const hold = useHold(HOLD_TO_START_MS, () => usePlayback.getState().goTo(1));
  return (
    <button
      type="button"
      className={hold.holding ? 'icon hold to-start holding' : 'icon hold to-start'}
      style={{ '--hold-ms': `${HOLD_TO_START_MS}ms` } as CSSProperties}
      aria-label={t('viewer.first')}
      title={t('viewer.firstTitle')}
      disabled={step <= 1}
      onPointerDown={(e) => hold.press(e)}
      {...hold.buttonProps}
      // A click from the keyboard has no pointer behind it (detail 0).
      onClick={(e) => e.detail === 0 && usePlayback.getState().goTo(1)}
    >
      <FirstIcon />
    </button>
  );
}

/** How long to hold the reset button before it turns following each step on or off. */
const HOLD_TO_FOLLOW_MS = 700;

/**
 * Resets the view on a click. Held down (filling up as it is), it turns following each step on or off instead:
 * the camera framing every new step, as it does to begin with. Lit while following.
 */
function ResetButton() {
  const { t } = useTranslation();
  const follow = useViewer((s) => s.follow);
  const hold = useHold(HOLD_TO_FOLLOW_MS, () => useViewer.getState().toggleFollow());
  return (
    <button
      type="button"
      className={['icon hold to-start', hold.holding && 'holding', follow && 'following'].filter(Boolean).join(' ')}
      style={{ '--hold-ms': `${HOLD_TO_FOLLOW_MS}ms` } as CSSProperties}
      aria-label={t('viewer.reset')}
      title={follow ? t('viewer.resetFollowingTitle') : t('viewer.resetTitle')}
      onPointerDown={(e) => hold.press(e)}
      {...hold.buttonProps}
      onClick={() => {
        if (!hold.wasHeld()) useViewer.getState().resetCamera();
      }}
    >
      <ResetIcon />
    </button>
  );
}

/** The range thumb's width (app.css): its centre runs from half this in from one end of the track to the other. */
const THUMB_PX = 16;
/** How near the thumb a press has to start to jog the paper rather than jump: further for a finger than a mouse. */
const NEAR_MOUSE_PX = 10;
const NEAR_TOUCH_PX = 28;
/** Jogging, how far to drag to play one step's fold: slow enough to stop anywhere in it, even on a phone. */
const JOG_PX_PER_STEP = 200;

/** A drag on the scrubber: where it started, and how many pixels make a step (0 when it follows the track). */
interface Drag {
  id: number;
  x: number;
  pos: number;
  perStep: number;
}

/**
 * Drag through the whole model, stopping anywhere, even halfway through a fold. Pressed near the thumb, a drag
 * jogs the paper slowly back and forth through the fold it's in, wherever on the track the finger goes; pressed
 * anywhere else, the paper jumps there and follows the track, for long moves through the model.
 * A diamond marks where each section starts (each topic of a lesson), and a ring each key point (a complex fold);
 * clicking one goes there. Its own component because it re-renders on every animation frame.
 */
function Scrubber({ sections, keyPoints }: { sections: Mark[]; keyPoints: Mark[] }) {
  const pos = usePlayback((s) => s.pos);
  const total = usePlayback((s) => s.total);
  const step = usePlayback((s) => s.step);
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const drag = useRef<Drag | null>(null);
  const [jogging, setJogging] = useState(false);

  /** Where the thumb's centre runs on screen, and the position under `x` on it. */
  const track = () => {
    const box = input.current!.getBoundingClientRect();
    const left = box.left + THUMB_PX / 2;
    const width = Math.max(1, box.width - THUMB_PX);
    const max = Math.max(1, usePlayback.getState().total);
    return { left, width, max, at: (x: number) => ((x - left) / width) * max };
  };
  const end = () => {
    drag.current = null;
    setJogging(false);
  };

  return (
    // The input shows the place and takes the keyboard; a press anywhere on it (or a little above or below) is
    // handled here instead, so a drag can jog.
    <div
      className="scrubber"
      data-jogging={jogging || undefined}
      onPointerDown={(e) => {
        const playback = usePlayback.getState();
        if (!playback.total || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('.section-mark')) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const { left, width, max, at } = track();
        const thumb = left + (playback.pos / max) * width;
        const near = Math.abs(e.clientX - thumb) <= (e.pointerType === 'mouse' ? NEAR_MOUSE_PX : NEAR_TOUCH_PX);
        // Jogging is never quicker than following the track, however few steps there are.
        const perStep = near ? Math.max(JOG_PX_PER_STEP, (2 * width) / max) : 0;
        drag.current = { id: e.pointerId, x: e.clientX, pos: playback.pos, perStep };
        setJogging(near);
        // Either way the paper stops: held where it is to jog, or jumped to the press.
        playback.scrub(near ? playback.pos : at(e.clientX));
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d || e.pointerId !== d.id) return;
        const playback = usePlayback.getState();
        if (!d.perStep) {
          playback.scrub(track().at(e.clientX));
          return;
        }
        const want = d.pos + (e.clientX - d.x) / d.perStep;
        const p = Math.min(playback.total, Math.max(0, want));
        // Dragged on past either end: start again from there, so coming back moves the paper straight away.
        if (p !== want) Object.assign(d, { pos: p, x: e.clientX });
        playback.scrub(p);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <input
        ref={input}
        type="range"
        min={0}
        max={Math.max(1, total)}
        step={0.001}
        value={pos}
        list="step-ticks"
        disabled={!total}
        aria-label={t('viewer.progress')}
        aria-valuetext={step === 0 ? t('viewer.start') : t('viewer.stepOf', { step, total })}
        onChange={(e) => usePlayback.getState().scrub(Number(e.target.value))}
      />
      {/* A tick where each step ends. */}
      <datalist id="step-ticks">
        {Array.from({ length: total + 1 }, (_, i) => (
          <option key={i} value={i} />
        ))}
      </datalist>
      {total > 0 &&
        [
          ...sections.map((s) => ({ ...s, className: 'section-mark', label: t('viewer.section', { name: s.name, step: s.step }) })),
          ...keyPoints.map((s) => ({ ...s, className: 'section-mark key-point-mark', label: t('viewer.keyPointMark', { name: s.name, step: s.step }) })),
        ].map((s) => (
          <button
            key={s.step}
            type="button"
            className={s.className}
            // Where the step starts on the track (the thumb's centre runs from half its width in).
            style={{ '--at': (s.step - 1) / total } as CSSProperties}
            aria-label={s.label}
            title={s.label}
            onClick={() => usePlayback.getState().goTo(s.step)}
          />
        ))}
    </div>
  );
}
