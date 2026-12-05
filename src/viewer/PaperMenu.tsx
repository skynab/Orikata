import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PatternIcon } from '../app/icons';
import { useSettings } from '../state/settings';
import { patternCanvas, PATTERNS, printedSide, printing, type Pattern } from './patterns';

/** The colour swatches are drawn in for a sheet with no colour to print in (white on both sides): a typical model's blue. */
const SAMPLE = '#3f7cc0';
const WHITE = '#f6f3ec';

/**
 * The viewer's Paper button, in the step bar: plain paper or a pattern printed on it, on its coloured side only or on
 * both sides. The choice is the same for every model, kept in this browser, and the model changes as it's made. The
 * swatches show the model's own paper: its coloured side, and a corner folded over to show the other side.
 */
export function PaperButton({ sheet }: { sheet?: { front: string; back: string } }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const paper = useSettings((s) => s.paper);
  const bothSides = useSettings((s) => s.bothSides);
  const set = useSettings.getState().set;

  // Close when clicking anywhere else, or pressing Escape.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);

  const look = paperLook(sheet, bothSides);
  return (
    <div className="paper-box" ref={box}>
      <button
        type="button"
        className="icon"
        aria-label={t('viewer.paper')}
        title={t('viewer.paperTitle')}
        aria-expanded={open}
        aria-controls={open ? 'paper-menu' : undefined}
        onClick={() => setOpen(!open)}
      >
        <PatternIcon />
      </button>
      {open && (
        <div className="paper-menu" id="paper-menu" role="group" aria-label={t('viewer.paper')}>
          <div className="segmented" role="group" aria-label={t('viewer.printOn')}>
            <button type="button" aria-pressed={!bothSides} onClick={() => set({ bothSides: false })}>
              {t('viewer.oneSide')}
            </button>
            <button type="button" aria-pressed={bothSides} onClick={() => set({ bothSides: true })}>
              {t('viewer.bothSides')}
            </button>
          </div>
          <div className="swatches" role="radiogroup" aria-label={t('viewer.patternsLabel')}>
            {(['plain', ...PATTERNS] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={paper === id}
                className="swatch"
                title={t(`viewer.patterns.${id}`)}
                aria-label={t(`viewer.patterns.${id}`)}
                onClick={() => set({ paper: id })}
              >
                <img src={swatch(id, look)} alt="" width={32} height={32} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** How a swatch shows the paper: its coloured side's colour, and the other side's: printed in a colour, or its own (`own`). */
interface Look {
  top: string;
  under: string;
  underPrinted: boolean;
  own: string;
}

/** The model's paper as the swatches show it: its first sheet, coloured side up, as `printing` prints it. */
function paperLook(sheet: { front: string; back: string } | undefined, both: boolean): Look {
  const side = sheet && printedSide(sheet.front, sheet.back);
  if (!sheet || !side) return { top: SAMPLE, under: both ? printing(SAMPLE, WHITE, true).back! : WHITE, underPrinted: both, own: WHITE };
  const colours = printing(sheet.front, sheet.back, both);
  const other = side === 'front' ? 'back' : 'front';
  return { top: sheet[side], under: colours[other] ?? sheet[other], underPrinted: colours[other] !== null, own: sheet[other] };
}

const swatches = new Map<string, string>();

/** A small picture of a paper choice, for its button: a square of it, a corner folded over to show the other side. Made once for each look. */
function swatch(id: 'plain' | Pattern, look: Look): string {
  const key = `${id} ${look.top} ${look.under} ${look.underPrinted} ${look.own}`;
  let url = swatches.get(key);
  if (!url) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    // Two repeats of a tile across, so the motif reads at this size.
    const fill = (colour: string, printed: boolean) => (id === 'plain' || !printed ? colour : ctx.createPattern(patternCanvas(id, colour, 48), 'repeat')!);
    ctx.fillStyle = fill(look.top, true);
    ctx.fillRect(0, 0, 64, 64);
    // The corner folded over, its other side up.
    ctx.beginPath();
    ctx.moveTo(30, 64);
    ctx.lineTo(64, 30);
    ctx.lineTo(64, 64);
    ctx.closePath();
    ctx.fillStyle = id === 'plain' ? look.own : fill(look.under, look.underPrinted);
    ctx.fill();
    ctx.strokeStyle = 'rgb(0 0 0 / 0.25)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(30, 64);
    ctx.lineTo(64, 30);
    ctx.stroke();
    url = canvas.toDataURL();
    swatches.set(key, url);
  }
  return url;
}
