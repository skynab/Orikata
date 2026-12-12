# Plan: Orikata on Android and iOS

Orikata is to go on sale as a cheap paid app on Google Play and the App Store, with the website alongside
(`docs/launch-legal.md`). This plan covers getting the website ready to be those apps: how they're built, what the
code still needs, what only the owner can do, and the store listings. Written 6 December 2026; kept up to date as
items close.

## Approach (decided 6 December 2026)

- **Capacitor wraps the built site.** `npm run build:app` builds the site in the `app` mode and copies `dist/` into
  two native projects, `android/` (opened in Android Studio) and `ios/` (opened in Xcode on a Mac). The apps carry
  every file, so they work offline from the first launch and don't depend on the website being up. One codebase
  serves the website and both apps.
- **Not a Trusted Web Activity** (Google's way of putting a website in the Play Store): it's Android only, and it
  loads the live website, so the app would only be as available as GitHub Pages.
- **Not a rewrite in React Native or native code**: the 3D viewer, the fold engine and the gallery would all have
  to be rebuilt, for no gain a learner would notice.
- **The `app` mode** (`vite build --mode app`, see `vite.config.ts` and `src/config.ts`) is the website's build with:
  - no service worker or web manifest. The files are already on the phone, iOS doesn't run service workers in a
    Capacitor app, and a cache could keep showing an old version after a store update.
  - the base path always `/`, whatever `BASE_PATH` says.
  - Donate always off. Apple and Google don't allow outside payment links, so the `VITE_DONATE_LINK_*` settings are
    ignored, even if they're set.
  - the Studio always off, and sign-in always off. An emailed sign-in link comes back to a web address, which can't
    reach the app (see "Later").
- **App ID `com.zarosoftware.orikata`** (in `capacitor.config.js`). Both stores tie the app to it for good once the
  first build is uploaded, so confirm it before then. Changing it before then means renaming the Android package
  folders and the iOS bundle ID.

## Building the apps

1. `npm run build:app`: type-checks, writes the version into both projects (item 9), builds `dist/` in the `app`
   mode and copies it into `android/` and `ios/` (`cap sync`). The copies aren't in git, so run it after every change
   and before opening a native project.
2. `npm run android` opens `android/` in Android Studio, which builds the app and runs it on a phone or an emulator.
   `npm run ios` opens `ios/` in Xcode, on a Mac only.

The first time Capacitor's command runs, it may ask whether to send its makers anonymous usage data. Set
`CAP_TELEMETRY_DISABLED=1`, or run `npx cap telemetry off` once, to keep it off.

The dev server doesn't watch `android/` or `ios/` (`server.watch` in `vite.config.ts`). Until it was told not to, on
6 December 2026, each dev server running in the folder took most of a processor core watching them, which slowed the
unit tests twelvefold and timed some out.

`capacitor.config.js` is JavaScript, not TypeScript: Capacitor reads a `.ts` config with TypeScript's JavaScript API,
which TypeScript 7 doesn't have. The iOS project uses Swift Package Manager, so it needs no CocoaPods.

## What only the owner can do

| Item | Status | Notes |
|---|---|---|
| D-U-N-S number for Zaro Software LLC | Open | Both stores need one for an organisation account. Free from Dun & Bradstreet, but can take a couple of weeks: ask first. |
| Apple Developer Program, as an organisation | Open | $99 a year. Then sign the Paid Apps agreement and fill in banking and tax in App Store Connect. |
| Google Play Console, as an organisation | Open | $25 once. Then set up a payments profile. An organisation account skips the rule that new personal accounts must run a 14-day closed test with 12 testers. |
| Android Studio on this PC | Open | Not installed (checked 6 December 2026: no Java, no Android SDK). It brings both. Needed to build and run the Android app. |
| A Mac for iOS | Open | iOS apps are built and uploaded only with Xcode on macOS. A used Mac mini, a rented cloud Mac, or a build service with macOS machines (Codemagic, GitHub Actions). |
| Confirm the app ID | Open | `com.zarosoftware.orikata`, set 6 December 2026. Permanent once uploaded. |
| Price in each store | Open | Both stores collect sales tax and VAT themselves. |
| The website: full app or landing page? | Open | The website on GitHub Pages is the whole app, free. With paid apps, it could stay as it is, or become a landing page with a demo and links to the stores. Nothing technical waits on this. |
| Contact email (`VITE_CONTACT_EMAIL`) | Open | Set for the website and every app build: both stores expect the privacy policy to say how to reach you. Also in `docs/launch-legal.md`. |
| A domain in the LLC's name | Open | For the store listings' support and privacy policy addresses. Candidates are in `docs/launch-legal.md`. The GitHub Pages address works until then. |

## Code

| # | Item | Status |
|---|---|---|
| 1 | Capacitor, and the `android/` and `ios/` projects | Done 6 December 2026: Capacitor 9.1, made on Windows; neither has been built yet (no Android Studio here, no Mac). They still have Capacitor's own icon and splash screen (items 4 and 8) and version 1.0 (item 9). |
| 2 | The `app` mode and `npm run build:app` | Done 6 December 2026. Checked in Chromium at desktop and phone sizes, loading `dist/` from disk: the gallery and a deep link to the crane work with no errors, and with Donate links, a Supabase project and `VITE_STUDIO=on` all set there's still no Donate, Studio, sign-in, manifest or service worker (the website's build with the same settings shows them all). The settings' values can still sit unused in the bundle, since `src/config.ts` reads the whole of `import.meta.env`, so leave them unset for app builds anyway. |
| 3 | Safe areas: the top bar (`.topbar` in `src/app/app.css`) had no `env(safe-area-inset-top)` padding, so it sat under the iPhone's notch and Android's status bar (Android 15 and later draw apps edge to edge). The sides needed left and right insets for landscape. Only the bottom bar had its inset. | Done 6 December 2026: the body keeps the sides clear, the top bar grows by the top's inset and the footer by the bottom's. Checked in Chromium with simulated insets (an iPhone's 59 px notch and 34 px home indicator upright, 59 px each side and 21 px below sideways); with none, nothing moves. On Android, Capacitor hands the page these insets when its web view is version 140 or later, and keeps the page clear of the bars itself on older ones. Sideways on a phone, the step's controls wrap onto two lines and leave the 3D view short (item 13). |
| 4 | Status bar and splash screen: native apps ignore the `theme-color` tags, so colour the status bar, light and dark, and add a splash screen (`@capacitor/splash-screen`) in the paper's colours. | Done 6 December 2026. The status bar is see-through, with the top bar's colour behind it (item 3); `src/app/native.ts` turns its text and icons light or dark with Orikata's theme, the menu's or the device's, using Capacitor's own SystemBars (so no `@capacitor/status-bar`). The splash screen is Orikata's icon on the page's white or `#16171A`, and goes once the first page is drawn, or after 3 s if that never happens. Android's colours are in `android/app/src/main/res/values*/colors.xml`; iOS's is the launch screen's Splash image (item 8). Checked in Chromium with a stand-in for Capacitor's Android bridge: the right calls go out at start, when the device turns dark and at each press of the theme button. The website's build leaves all of it out. |
| 5 | Android's Back button should walk back through pages and leave the app from the gallery. | Done 6 December 2026. Capacitor's core doesn't handle it, so Back left the app from any page; `@capacitor/app` with nothing listening goes back while it can, then does nothing. So `src/app/native.ts` listens: Back closes an open dialog, otherwise goes back a page, and from the first page puts the app in the background, as Android does. Steps don't add to the history, so from a model it's straight back to the gallery. Checked in Chromium by pressing Back through a stand-in bridge. |
| 6 | Outside links (the homepages on the Licences page, the contact email on the FAQ and privacy pages) must open in the phone's browser or mail app, not inside the app with no way back. `@capacitor/browser` if they don't. | Done 6 December 2026, with no code: Capacitor already hands every page outside the app's own address to the phone, new windows included (`Bridge.launchIntent` on Android, `UIApplication.shared.open` on iOS). Read in Capacitor 9.1's source, not yet seen on a phone. |
| 7 | Saved things on the phone: progress, favourites, settings, theme and language are in `localStorage` (`src/state/*.ts`, `src/app/theme.ts`, `src/i18n/index.ts`). iOS may clear a web view's storage when the phone runs short of space. Keep them in `@capacitor/preferences` in the apps, copying over what's there on first launch. | Done 6 December 2026, in `src/app/native.ts`: `localStorage` stays what the code uses, and the apps keep a copy of all of it in Preferences, made at each launch and on every write. If the web view's copy has gone (its `gami.kept` mark with it), the next launch puts it back and reloads once, behind the splash screen. Checked in Chromium with a stand-in bridge: a theme and the crane's progress came back after the page's storage was wiped, removals are copied, and a fresh install starts once with no reload. |
| 8 | Icons: the App Store needs a 1024 × 1024 icon with no transparency, and `scripts/build-icons.ts` made 512 at most. Add a 1024 render, then make every native size, and Android's adaptive icon. | Done 6 December 2026, by `scripts/build-icons.ts` itself (`npm run icons`) rather than `@capacitor/assets`, so no image library is needed: the App Store's 1024 px icon (no transparency), Android's launcher icons at each density with the adaptive icon's mark over indigo, and the splash images, light and dark (Android's fallback ones, and iOS's launch screen). The website's icons come out byte for byte as before. Added 10 December 2026: Google Play's 512 px listing icon (`store/`), and Android 13's themed icon, the mark alone in one colour with its faint half see-through, as the adaptive icon's `<monochrome>` layer, which the phone tints to match the wallpaper. |
| 9 | Version numbers: each upload needs a higher build number (Android's `versionCode`, iOS's build number) as well as the version people see. Take both from `package.json`, which the update-version skill already changes. | Done 6 December 2026: `scripts/app-version.ts` writes the version and a build number of MAJOR × 10000 + MINOR × 100 + PATCH (0.8.0 → 800) into `android/app/build.gradle` and the Xcode project. `npm run build:app` and the update-version skill run it, and `scripts/app-version.test.ts` fails if they're out of step. To upload again with nothing else changed, bump the patch. |
| 10 | Release signing: an Android upload key, kept out of the repository and backed up (Play App Signing holds the real key); Xcode's automatic signing for iOS. | Open |
| 11 | Wording that says "browser" or "website" where the app is meant: the privacy policy's hosting paragraph (the apps load nothing from the internet) and anything else found on a read through the app. Also its line that uninstalling the app removes what Orikata remembers: Android backs up an app's data to the person's Google account unless the app says not to (`android:allowBackup="true"` in `android/app/src/main/AndroidManifest.xml`, as Capacitor made it), so a reinstall can bring it back. | Done 6 December 2026: backups stay on, and the policy (version 1.1, `docs/privacy-policy-history.md`) no longer says what Orikata remembers never leaves the device or goes when the app is uninstalled; it says Orikata keeps only what it needs to work well, and nothing that identifies you. The hosting paragraph, the same day, became The website and the apps: the website's host logs requests, the apps load nothing from the internet (234 requests in the app build, none outside it), the stores handle downloads and payments, and links to other sites go to sites with their own policies. One paragraph for both, since the stores link to the website's page. Waiting for the owner's review. |
| 12 | CI: a job that runs `npm run build:app` and builds the Android app, so a change that breaks the app build shows up. | Android added 10 December 2026: the `android` job in `.github/workflows/test.yml` runs on every push to `dev` and `main` and every pull request, beside the unit and end-to-end tests. It runs `npm run build:app`, then Gradle's `assembleDebug` on Java 21, unsigned, keeping nothing. Not yet run when added: its first run is the Android project's first real build anywhere. It passed that day, and again on 11 December with the themed icon (8), Gradle taking under a minute. iOS added the same day: the `ios` job runs `npm run build:app` on a macOS runner, then `xcodebuild` builds the App scheme for an iPhone in its release configuration with signing off, keeping nothing. A macOS runner is slower, so it runs only on pushes to `main`, pull requests into `main` (the release ones) and runs started by hand (Actions → Tests → Run workflow, on any branch). Not yet run when added: its first run is the iOS project's first build anywhere. Still to come, once there are signing keys (item 10): signed builds for Google Play's internal testing and TestFlight, started by hand or by a version tag rather than by every push. |
| 13 | Real phones: the 3D viewer on a cheap, older Android phone (WebGL is where a slow phone shows), an iPhone, an iPad if iPads are offered, and landscape. | Open |

## Store listings and review

- **Listings:** Orikata™ as the name; a description in English, Spanish, French and Japanese (the app already
  speaks all four); screenshots at each size the stores ask for (and iPad's, if offered); Google Play's 1024 × 500
  feature graphic; category Education. Done 10 December 2026, but for the screenshots: `store/` has each store's
  text in all four languages, one file per field and checked against the stores' limits by
  `scripts/store-listing.test.ts`, Google Play's icon and feature graphic (`npm run icons`, `npm run
  feature-graphic`), and the fields that aren't per language (`store/README.md`). Screenshots wait for the phones
  (item 13).
- **Addresses:** a privacy policy URL (the website's `/privacy` page) and a support URL, which Apple requires.
- **Forms:** Google Play's Data safety and Apple's App Privacy say "no data collected" and "no tracking"; the age
  rating is 4+ on Apple and Everyone on Google (`docs/launch-legal.md`).
- **Apple's privacy manifest:** the iOS app declares why it uses the APIs Apple asks about (`PrivacyInfo.xcprivacy`
  in the Xcode project). Capacitor's own is included; check Xcode's privacy report before the first upload.
- **Apple's minimum functionality rule (4.2)** turns down apps that are only a website in a frame. An offline,
  interactive 3D folding guide should pass. Keep website-only things, like Donate, out of the app.
- **Up-to-date tools:** Google Play only accepts apps that target a recent Android version (it moves up each August),
  and Apple only accepts builds from a recent Xcode. Keep Capacitor, Android Studio and Xcode current.
- **Proof of first use:** note the date the app first goes on sale in each store, with screenshots of the listing
  (see "The name" in `docs/launch-legal.md`).

## Later: when sign-in or the Studio come back

- **Sign-in:** the emailed link comes back to `location.href` (`src/auth/store.ts`), which in an app is an address
  only the app can see. It needs the link to open the app (Android App Links and iOS Universal Links, on a domain the
  LLC owns) and those addresses in Supabase's redirect list. Apple also requires an app that makes accounts to let
  people delete theirs inside the app.
- **The Studio's export:** saving a `.fold` file uses a browser download (`download` in `src/routes/Studio.tsx`),
  which a web view ignores. It needs the share sheet (`@capacitor/share`) or `@capacitor/filesystem`. Its notes about
  designs being "kept in this browser" would need app wording too.

## Order of work

1. **Owner, now:** ask for the D-U-N-S number, since it takes longest; then the two developer accounts.
2. **Code:** item 10 above (12 and 13 come with the phones), and the owner's review of the privacy policy's
   version 1.1 (item 11).
3. **Android first**, since it builds on this PC: install Android Studio, run the app on a phone, then upload to
   Google Play's internal testing track.
4. **iOS** once a Mac is to hand: open `ios/` in Xcode, run it on an iPhone, then TestFlight.
5. **Listings, review and launch**, with the open items in `docs/launch-legal.md` closed first. The text and
   Google Play's images are ready in `store/`; the screenshots come from step 3 and 4's phones.

## Progress

- 6 December 2026: plan written. Capacitor added, with the `android/` and `ios/` projects, the `app` mode and
  `npm run build:app` (code items 1 and 2). Later the same day: safe areas (3), the status bar and splash screen (4),
  icons and splash images (8) and version numbers (9); outside links found to need nothing (6), what Orikata
  remembers kept in Preferences (7), and Android's Back button (5). None of it has run on a phone yet.
- 10 December 2026: CI builds the Android app on every push, its first build anywhere, and passed; and the iOS app,
  unsigned, on `main` and release pull requests, not yet run (12). Google Play's listing icon and Android's themed
  icon (8), and the store listings in `store/`: the text in four languages and Google Play's feature graphic.
