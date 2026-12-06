/**
 * What the Android and iOS apps do that the website doesn't, loaded only in their build (see main.tsx and
 * docs/mobile-apps-plan.md): the status bar's text and icons follow Orikata's light or dark theme, and the splash
 * screen stays up until the first page has been drawn.
 */
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { SplashScreen } from '@capacitor/splash-screen';
import { getTheme, THEME_CHANGE } from './theme';

const deviceDark = matchMedia('(prefers-color-scheme: dark)');

/** Light text and icons over the dark theme, dark over the light; the theme chosen in Orikata's menu, or the device's. */
function styleStatusBar() {
  const theme = getTheme();
  const dark = theme === 'dark' || (theme === 'system' && deviceDark.matches);
  // `Dark` is the style for a dark background: light text and icons.
  void SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light });
}

export function startNative() {
  if (!Capacitor.isNativePlatform()) return;
  styleStatusBar();
  deviceDark.addEventListener('change', styleStatusBar);
  window.addEventListener(THEME_CHANGE, styleStatusBar);
  // Two frames on, the first page has been painted, not only put together. If this never runs, the splash screen
  // goes after a few seconds anyway (capacitor.config.js).
  requestAnimationFrame(() => requestAnimationFrame(() => void SplashScreen.hide()));
}
