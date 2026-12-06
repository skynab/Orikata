/**
 * What the Android and iOS apps do that the website doesn't, loaded only in their build (see main.tsx and
 * docs/mobile-apps-plan.md): what Orikata remembers is kept where the phone won't clear it, Android's Back button goes
 * back, the status bar's text and icons follow Orikata's light or dark theme, and the splash screen stays up until the
 * first page has been drawn.
 */
import { App } from '@capacitor/app';
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import { getTheme, THEME_CHANGE } from './theme';

/*
 * What Orikata remembers (theme, language, viewer settings, progress, favourites, the gallery's filters) is in
 * localStorage, which iOS may clear from an app's web view when the phone runs short of space. So the apps keep a copy
 * of all of it in Preferences (UserDefaults on iOS, SharedPreferences on Android), which only uninstalling removes,
 * and put it back if the web view's copy is ever lost. localStorage stays what the code reads and writes, so nothing
 * else changes: every write to it is copied as it's made.
 */

/** Set in both once a whole copy has been made. Gone from localStorage alone, the web view's storage was cleared. */
const KEPT = 'gami.kept';

/** Puts back what was kept, if the web view lost it. True if it did, and the page is reloading to start with it. */
async function restoreIfCleared(): Promise<boolean> {
  if (localStorage.getItem(KEPT) !== null) return false;
  // Never kept: the app's first launch.
  if ((await Preferences.get({ key: KEPT })).value === null) return false;
  const { keys } = await Preferences.keys();
  const values = await Promise.all(keys.map((key) => Preferences.get({ key })));
  keys.forEach((key, i) => {
    const { value } = values[i];
    if (value !== null) localStorage.setItem(key, value);
  });
  location.reload();
  return true;
}

/** Copies each later change to localStorage, then all of it as it is now. */
async function keepCopies() {
  // From now on, so a change made while the copy below is under way isn't lost: Preferences takes calls in order.
  const { setItem, removeItem, clear } = Storage.prototype;
  Storage.prototype.setItem = function (key: string, value: string) {
    setItem.call(this, key, value);
    if (this === localStorage) void Preferences.set({ key, value: String(value) });
  };
  Storage.prototype.removeItem = function (key: string) {
    removeItem.call(this, key);
    if (this === localStorage) void Preferences.remove({ key });
  };
  Storage.prototype.clear = function () {
    clear.call(this);
    if (this === localStorage) void Preferences.clear();
  };

  const { keys } = await Preferences.keys();
  const local = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)!).filter((key) => key !== KEPT);
  await Promise.all([
    // Gone from localStorage since the last copy (looked at now, not before the wait, in case one was just made).
    ...keys.filter((key) => key !== KEPT && localStorage.getItem(key) === null).map((key) => Preferences.remove({ key })),
    ...local.map((key) => Preferences.set({ key, value: localStorage.getItem(key)! })),
  ]);
  // Last, so a copy cut short is never taken for a whole one.
  localStorage.setItem(KEPT, '1');
}

/**
 * Android's Back button (or gesture): closes an open dialog, as Escape does (Modal.tsx); otherwise goes back a page;
 * from the first page, puts the app in the background, as Android does with one that doesn't listen. Without this,
 * Capacitor's App plugin goes back while it can and then does nothing. Steps change the address without adding to
 * the history (ModelViewer.tsx), so from a model it's straight back to where it was opened from.
 */
function listenForBack() {
  void App.addListener('backButton', ({ canGoBack }) => {
    const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
    if (dialog) dialog.close();
    else if (canGoBack) history.back();
    else void App.minimizeApp();
  });
}

const deviceDark = matchMedia('(prefers-color-scheme: dark)');

/** Light text and icons over the dark theme, dark over the light; the theme chosen in Orikata's menu, or the device's. */
function styleStatusBar() {
  const theme = getTheme();
  const dark = theme === 'dark' || (theme === 'system' && deviceDark.matches);
  // `Dark` is the style for a dark background: light text and icons.
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
}

export async function startNative() {
  if (!Capacitor.isNativePlatform()) return;
  // Reloading with what was kept: the splash screen stays up until the page starts again.
  if (await restoreIfCleared()) return;
  void keepCopies();
  listenForBack();
  styleStatusBar();
  deviceDark.addEventListener('change', styleStatusBar);
  window.addEventListener(THEME_CHANGE, styleStatusBar);
  // Two frames on, the first page has been painted, not only put together. If this never runs, the splash screen
  // goes after a few seconds anyway (capacitor.config.js).
  requestAnimationFrame(() => requestAnimationFrame(() => void SplashScreen.hide()));
}
