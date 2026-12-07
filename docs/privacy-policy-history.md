# Privacy policy history

The policy is at `/privacy`. Its text is the `privacy` block in `src/i18n/en.ts`, with Japanese, Spanish and
French translations, and it's put together in `src/routes/Privacy.tsx`. The English version is the one that
applies.

**Every change to what the policy says gets a new version here.** Move `PRIVACY_VERSION` and `PRIVACY_UPDATED`
in `Privacy.tsx` on, and say what changed and why. Fixing a typo or a translation without changing the meaning
needs neither.

The policy describes the build it's in, so one version has a few forms:

| Build | Sections shown |
|---|---|
| Store apps (no sign-in, no Donate) | Device, The website and the apps, Children (no data collected), Contact, Changes |
| Website with Donate | Adds Donations and Your choices |
| Website with sign-in (not planned for launch) | Adds If you sign in, Reporting a model and Your choices, plus the 13+ age rule under Children |

Without `VITE_CONTACT_EMAIL`, Contact points to the store page or website instead of an email address.

## Versions

### 1.1 (6 December 2026)

What stays on your device no longer says that what Orikata remembers never leaves the device, or that
uninstalling the app removes it. The Android app's data can go into Android's backup to the person's Google account
(`android:allowBackup` in `android/app/src/main/AndroidManifest.xml`) and come back when the app is installed again,
and the apps also keep a copy in the phone's own app settings (`src/app/native.ts`). In their place, as the owner asked:
"It keeps only what it needs to work well, and nothing that identifies you." The browser's "clear the
site's data" was dropped with the uninstall line.

Loading Orikata became **The website and the apps**, since the hosting it described is only the website's. The
store apps carry every file and load nothing from the internet while they're used (checked in the app build: 234
requests across the gallery, four 3D models and the Licences, Privacy and FAQ pages, none leaving the app). The
policy the stores link to is the website's page, so one paragraph covers both: the host's request logs on the
website, nothing loaded by the apps, the stores' handling of downloads and payments, and links to other sites
(the libraries' homepages) opening sites with policies of their own. Both changes were made the same day, before 1.1
was published, so they share the version. Written for the owner to review.

### 1.0 (27 November 2026)

The first version, written before launch.

- No ads, analytics or trackers, and nothing sold.
- Settings, progress and favourites stay on the device, and so do Studio designs in builds with the Studio
  (`VITE_STUDIO`). Without it, the intro and the device section don't mention designing.
- The host's request logs are mentioned, and so are the stores' own handling of downloads and payments.
- Sign-in, reports and Stripe donations are described only in the builds that have them.
- **Your choices** (to see, correct or delete what we hold, answered within 30 days) appears only where
  something is held, which means sign-in or donation records. In the store apps there's nothing to ask
  about, so it's left out.
