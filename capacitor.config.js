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
};
