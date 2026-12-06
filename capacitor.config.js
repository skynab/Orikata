// Capacitor wraps the built site into the Android and iOS apps: `npm run build:app` builds it in the `app` mode and
// copies dist/ into android/ and ios/. See docs/mobile-apps-plan.md.
//
// JavaScript, not TypeScript: Capacitor reads a .ts config with TypeScript's JavaScript API, which TypeScript 7
// doesn't have.

/** @type {import('@capacitor/cli').CapacitorConfig} */
export default {
  // Both stores tie the app to this for good once its first build is uploaded. Confirm it before then.
  appId: 'com.zarosoftware.orikata',
  appName: 'Orikata',
  webDir: 'dist',
  plugins: {
    // Orikata's icon on the page's colour, light or dark: on Android the app icon on the launch theme's colour
    // (android/app/src/main/res/values*/colors.xml), on iOS the launch screen's Splash image. src/app/native.ts hides
    // it once the first page is drawn; the duration is only in case that never happens.
    SplashScreen: {
      launchShowDuration: 3000,
      launchAutoHide: true,
      showSpinner: false,
      // Where Android's own splash screen can't be used: the splash image fills the screen without being stretched.
      androidScaleType: 'CENTER_CROP',
    },
  },
};
