import { create } from 'zustand';
import { isPattern, type Pattern } from '../viewer/patterns';

/**
 * Small preferences kept in this browser: the cards' previews, set from the menu behind the Orikata name at the top
 * of the gallery, and the paper, set from the viewer. Storage can be blocked or cleared at any time, so every read
 * and write is allowed to fail quietly: the defaults come back.
 */

const KEY = 'gami.settings';

interface Settings {
  /** Whether a gallery card plays its folds when hovered, or when it's mid-screen on a touch screen. */
  previews: boolean;
  /** Plain coloured paper, or one of the patterns printed on it, on every model. */
  paper: 'plain' | Pattern;
  /** Whether a pattern is printed on both sides of the paper, or only on its coloured side (see `printing`). */
  bothSides: boolean;
}

const DEFAULTS: Settings = { previews: true, paper: 'plain', bothSides: false };

function read(): Settings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    const s = saved && typeof saved === 'object' ? (saved as Partial<Settings>) : {};
    return {
      previews: typeof s.previews === 'boolean' ? s.previews : DEFAULTS.previews,
      paper: isPattern(s.paper) ? s.paper : DEFAULTS.paper,
      bothSides: typeof s.bothSides === 'boolean' ? s.bothSides : DEFAULTS.bothSides,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

function save(settings: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Nothing to do: the setting lasts until the page is left.
  }
}

interface SettingsState extends Settings {
  set(change: Partial<Settings>): void;
}

export const useSettings = create<SettingsState>()((set, get) => ({
  ...read(),
  set(change) {
    const { previews, paper, bothSides } = { ...get(), ...change };
    save({ previews, paper, bothSides });
    set({ previews, paper, bothSides });
  },
}));
