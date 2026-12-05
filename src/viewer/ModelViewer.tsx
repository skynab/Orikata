import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useSearchParams } from 'react-router';
import { BackIcon, GuidesIcon, HideIcon, InstructionsIcon, KeyboardIcon } from '../app/icons';
import { Modal } from '../app/Modal';
import { TopBar } from '../app/TopBar';
import { stepDiagramSvg } from '../fold/diagram';
import { isKeyPoint } from '../fold/ops';
import type { OrigamiModel } from '../fold/types';
import { MODELS } from '../gallery/catalog';
import { useStepText } from '../i18n/steps';
import { BLANK_SHEET } from '../models';
import { usePlayback } from '../state/playback';
import { readProgress, saveProgress } from '../state/progress';
import { useViewer } from '../state/viewer';
import { nextSpeed, PlaybackBar } from './PlaybackBar';
import { VIEWS } from './views';

// three.js is most of the download, so the gallery never loads it.
const Stage = lazy(() => import('./Stage'));

/**
 * The viewer page: the 3D stage, the step card and the step bar, for any model.
 * `load` fetches the model's steps, or is null for a model whose steps aren't written yet.
 * `progressKey` names where this person's place in the model is remembered.
 */
export function ModelViewer({ progressKey, title, load, notice }: {
  progressKey: string;
  /** Shown straight away; the loaded model's own title replaces it if this is empty. */
  title: string;
  load: (() => Promise<OrigamiModel>) | null;
  /** A note above the step card, such as "Shared draft". */
  notice?: ReactNode;
}) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<OrigamiModel | null>(null);
  const [failed, setFailed] = useState(false);
  const [help, setHelp] = useState(false);
  const locked = useViewer((s) => s.locked);
  const guides = useViewer((s) => s.guides);
  const instructions = useViewer((s) => s.instructions);
  const { setView, toggleLock, toggleGuides, toggleInstructions, resetCamera, toggleFollow, toggleTable } = useViewer.getState();
  const step = usePlayback((s) => s.step);
  const total = usePlayback((s) => s.total);
  const finished = usePlayback((s) => s.total > 0 && s.pos >= s.total);
  const { goTo, back, replay, half, togglePlay } = usePlayback.getState();

  // The step in the address when the page opened, or where this person left off. After that, the address follows playback.
  const linked = Number(params.get('step') || NaN);
  const startStep = useRef(Number.isFinite(linked) ? linked : readProgress(progressKey)?.step || 1);
  const loader = useRef(load);
  loader.current = load;

  // Each model starts in the default view, unlocked, and plays its first step (or the linked one).
  useEffect(() => {
    useViewer.getState().init();
    setData(null);
    setFailed(false);
    let live = true;
    const loading = loader.current?.() ?? null;
    if (!loading) {
      setData(BLANK_SHEET);
      usePlayback.getState().load(0, 1);
    } else {
      loading.then(
        (model) => {
          if (!live) return;
          setData(model);
          usePlayback.getState().load(model.steps.length, startStep.current);
        },
        () => {
          if (!live) return;
          setFailed(true);
          setData(BLANK_SHEET);
        },
      );
    }
    return () => {
      live = false;
      usePlayback.getState().load(0, 1);
    };
  }, [progressKey]);

  useEffect(() => {
    // Not step 0, the paper before any fold: a look back there shouldn't lose someone's place.
    if (total && step > 0) saveProgress(progressKey, step, total);
  }, [progressKey, step, total]);

  useEffect(() => {
    if (!total || params.get('step') === String(step)) return;
    // Replace, not push: stepping through a model shouldn't fill the back button's history.
    setParams({ step: String(step) }, { replace: true });
  }, [step, total, params, setParams]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (help || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
      // Space on a focused button presses that button.
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return;
      if (e.key === 'ArrowLeft') back();
      else if (e.key === 'ArrowRight') goTo(step + 1);
      else if (e.key === 'Home') goTo(1);
      else if (e.key === 'End') goTo(total);
      else if (e.key === ' ') togglePlay();
      else if (e.key === 'r' || e.key === 'R') replay();
      else if (e.key === 'h' || e.key === 'H') half();
      else if (e.key >= '1' && e.key <= '4') setView(VIEWS[Number(e.key) - 1].id);
      else if (e.key === '0') resetCamera();
      else if (e.key === 'f' || e.key === 'F') toggleFollow();
      else if (e.key === 'l' || e.key === 'L') toggleLock();
      else if (e.key === 't' || e.key === 'T') toggleTable();
      else if (e.key === 'g' || e.key === 'G') toggleGuides();
      else if (e.key === 'i' || e.key === 'I') toggleInstructions();
      else if (e.key === 's' || e.key === 'S') nextSpeed();
      else if (e.key === '?') setHelp(true);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const current = data?.steps[step - 1];
  // A lesson teaches one fold or base to a section, so each step says which, and shows its paper diagram.
  const lesson = !!data && (MODELS.find((m) => m.id === data.id)?.category ?? data.about?.category) === 'lesson';
  const section = lesson ? data?.steps.slice(0, step).findLast((s) => s.section)?.section : undefined;
  // Built-in models' steps in the interface's language; anything else as written.
  const say = useStepText();
  const name = title || data?.title || '';
  const none = data !== null && total === 0;
  const hideButton = (
    <button
      type="button"
      className="icon small-icon"
      aria-label={t('viewer.hideInstructions')}
      title={t('viewer.hideInstructionsTitle')}
      onClick={toggleInstructions}
    >
      <HideIcon width={18} height={18} />
    </button>
  );

  return (
    <div className="app">
      <TopBar
        start={
          <>
            <Link to="/" className="icon" aria-label={t('viewer.allModels')} title={t('viewer.allModels')}>
              <BackIcon />
            </Link>
            <span className="page-title">{name}</span>
          </>
        }
        center={total > 0 && <span>{step === 0 ? t('viewer.start') : t('viewer.stepOf', { step, total })}</span>}
        end={
          <button type="button" className="icon shortcuts-button" aria-label={t('viewer.shortcuts')} title={t('viewer.shortcutsTitle')} onClick={() => setHelp(true)}>
            <KeyboardIcon />
          </button>
        }
      />

      <main className="stage" aria-label={t('viewer.stage', { name })}>
        {data && (
          <Suspense fallback={null}>
            {/* A click on the model while a fold moves pauses it there, as on a video. */}
            <Stage model={data} onTap={() => usePlayback.getState().pause()} />
          </Suspense>
        )}
        {locked && <div className="badge">{t('viewer.locked')}</div>}
        <FollowNotice />
        {notice && <div className="viewer-notice">{notice}</div>}
        {/* Hidden, the step card leaves a button in its corner to bring it back. */}
        {!instructions && (current || (total > 0 && step === 0)) && (
          <button
            type="button"
            className="secondary step-card-show"
            title={t('viewer.showInstructionsTitle')}
            onClick={toggleInstructions}
          >
            <InstructionsIcon width={18} height={18} />
            {t('viewer.showInstructions')}
          </button>
        )}
        {instructions && current && (
          <section className="step-card" aria-label={t('viewer.instructions')} aria-live="polite">
            {isKeyPoint(current) && <p className="key-point-label">{t('viewer.keyPoint')}</p>}
            <div className="step-card-head">
              <h2>
                {step}.{' '}
                {section && say(section) !== say(current.title) ? t('viewer.inSection', { section: say(section), title: say(current.title) }) : say(current.title)}
              </h2>
              <div className="step-card-actions">
                <button
                  type="button"
                  className="icon small-icon"
                  aria-label={t('viewer.guides')}
                  title={t('viewer.guidesTitle')}
                  aria-pressed={guides}
                  onClick={toggleGuides}
                >
                  <GuidesIcon width={18} height={18} />
                </button>
                {hideButton}
              </div>
            </div>
            <div className="step-card-body">
              {current.text && <p className="muted small">{say(current.text)}</p>}
              {lesson && data && <StepDiagram model={data} step={step} />}
            </div>
            {isKeyPoint(current) && <p className="muted small key-point-hint">{t('viewer.keyPointHint')}</p>}
            {finished && (
              <div className="done">
                <p>
                  <strong>{t('viewer.done')}</strong> {t('viewer.doneText')}
                </p>
                <div className="done-actions">
                  <Link to="/" className="primary small-button">
                    {t('viewer.another')}
                  </Link>
                  <button type="button" className="secondary" onClick={() => goTo(1)}>
                    {t('viewer.startOver')}
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
        {instructions && total > 0 && step === 0 && (
          <section className="step-card" aria-label={t('viewer.instructions')} aria-live="polite">
            <div className="step-card-head">
              <h2>{t('viewer.start')}</h2>
              <div className="step-card-actions">{hideButton}</div>
            </div>
            <p className="muted small">{t('viewer.startText')}</p>
          </section>
        )}
        {none && failed && (
          <section className="step-card" aria-label={t('viewer.instructions')}>
            <h2>{t('viewer.failed')}</h2>
            <p className="muted small">{t('viewer.failedText')}</p>
          </section>
        )}
        {none && !failed && (
          <section className="step-card" aria-label={t('viewer.instructions')}>
            <h2>{t('viewer.soon')}</h2>
            <p className="muted small">
              <Trans
                i18nKey="viewer.soonText"
                values={{ model: t(`models.${MODELS[0].id}.title`, { defaultValue: MODELS[0].title }) }}
                components={[<Link key="model" to={`/learn/${MODELS[0].id}`} />]}
              />
            </p>
          </section>
        )}
      </main>

      {help && <ShortcutsDialog onClose={() => setHelp(false)} />}

      <PlaybackBar
        sections={data?.steps.flatMap((st, i) => (st.section ? [{ step: i + 1, name: say(st.section) }] : [])) ?? []}
        keyPoints={data?.steps.flatMap((st, i) => (isKeyPoint(st) && !st.section ? [{ step: i + 1, name: say(st.title) }] : [])) ?? []}
        sheet={data?.sheets[0]}
      />
    </div>
  );
}

/**
 * The step drawn as a paper diagram would draw it, so the 3D fold teaches how to read those too. Small beside
 * the text; a click shows it bigger.
 */
function StepDiagram({ model, step }: { model: OrigamiModel; step: number }) {
  const { t } = useTranslation();
  const [big, setBig] = useState(false);
  const svg = useMemo(() => stepDiagramSvg(model, step), [model, step]);
  if (!svg) return null;
  return (
    <button
      type="button"
      className={big ? 'step-diagram big' : 'step-diagram'}
      aria-pressed={big}
      title={big ? t('viewer.diagramSmaller') : t('viewer.diagramBigger')}
      onClick={() => setBig((b) => !b)}
    >
      <img src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt={t('viewer.diagram')} />
    </button>
  );
}

/** A moment's word when following each step is turned on or off, so a hold that worked says so. */
function FollowNotice() {
  const { t } = useTranslation();
  const follow = useViewer((s) => s.follow);
  const [shown, setShown] = useState(false);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setShown(true);
    const hide = setTimeout(() => setShown(false), 2000);
    return () => clearTimeout(hide);
  }, [follow]);
  if (!shown) return null;
  return (
    <div className="badge follow-notice" role="status">
      {follow ? t('viewer.followOn') : t('viewer.followOff')}
    </div>
  );
}

/** Keys (or a key in `shortcuts`, for named keys) and what they do (a key in `shortcuts`). */
const SHORTCUTS: [string, string][] = [
  ['← →', 'prevNext'],
  ['shortcuts.homeEnd', 'firstLast'],
  ['shortcuts.space', 'play'],
  ['R', 'replay'],
  ['H', 'half'],
  ['S', 'speed'],
  ['G', 'guides'],
  ['I', 'instructions'],
  ['1 – 4', 'views'],
  ['L', 'lock'],
  ['T', 'table'],
  ['0', 'reset'],
  ['F', 'follow'],
];

function ShortcutsDialog({ onClose }: { onClose(): void }) {
  const { t } = useTranslation();
  return (
    <Modal title={t('viewer.shortcuts')} onClose={onClose}>
      <dl className="shortcuts">
        {SHORTCUTS.map(([keys, what]) => (
          <div key={keys}>
            <dt>
              <kbd>{keys.startsWith('shortcuts.') ? t(keys) : keys}</kbd>
            </dt>
            <dd>{t(`shortcuts.${what}`)}</dd>
          </div>
        ))}
      </dl>
      <form method="dialog">
        <button className="primary small-button">{t('common.close')}</button>
      </form>
    </Modal>
  );
}
