# Store listings

What goes on Orikata's pages in Google Play and the App Store: the text in English, Spanish, French and Japanese,
and Google Play's images, ready to paste into Play Console and App Store Connect. The rest of what the listings
need (screenshots, forms, review) is in `docs/mobile-apps-plan.md`, "Store listings and review". Written
10 December 2026.

## The files

One folder per store and language, one file per field. It's the layout fastlane uses (`supply` for Google Play,
`deliver` for the App Store, each pointed at its folder here), so the listings can be uploaded by it later.

| Store | Field | File | Most characters |
|---|---|---|---|
| Google Play | App name | `google-play/<language>/title.txt` | 30 |
| | Short description | `google-play/<language>/short_description.txt` | 80 |
| | Full description | `google-play/<language>/full_description.txt` | 4,000 |
| | App icon | `google-play/en-US/images/icon.png` | 512 × 512 px |
| | Feature graphic | `google-play/en-US/images/featureGraphic.png` | 1024 × 500 px, no transparency |
| App Store | Name | `app-store/<language>/name.txt` | 30 |
| | Subtitle | `app-store/<language>/subtitle.txt` | 30 |
| | Promotional text | `app-store/<language>/promotional_text.txt` | 170; can change at any time, without a new version |
| | Description | `app-store/<language>/description.txt` | 4,000 |
| | Keywords | `app-store/<language>/keywords.txt` | 100, separated by commas with no spaces |

- **Languages:** Google Play's `en-US`, `es-ES`, `fr-FR` and `ja-JP`; the App Store's `en-US`, `es-ES`, `fr-FR` and
  `ja`. The other Spanish stores (Google Play's `es-419`, the App Store's `es-MX`) can take the `es-ES` text as it
  is: like the app, it says *tú* and uses no words only Spain uses. The English is the app's own, with British
  spelling (favourites), so it suits `en-GB` too.
- **The descriptions** are the same text in both stores. Neither names the other store's platform, which both turn
  down.
- **The images** are Google Play's alone, used for every language. The App Store's icon comes from the iOS app
  itself (`ios/App/App/Assets.xcassets`). `npm run icons` draws the Play icon along with the apps' icons, and
  `npm run feature-graphic` draws the feature graphic: Orikata's icon and name beside seven finished models from
  the gallery, all traditional designs (`PROVENANCE.md`). Its name is in the system font of the machine that draws
  it (Segoe UI on Windows).
- **Not here yet:** screenshots, which need the apps running on phones and tablets (`docs/mobile-apps-plan.md`,
  code item 13).

`scripts/store-listing.test.ts` checks that every field is filled in every language the app speaks and within its
limit, that the names start with Orikata™, that neither store's text names the other's platform, that the gallery
still has more than the 100 models the text promises, and the images' sizes.

## Keeping it true

The text describes the apps, not the website: everything works offline, there's no account, no Studio and no
Donate, and nothing is collected. If the apps gain sign-in, the Studio or Donate, change "no account" and
"collects nothing about you", and the stores' privacy forms with them. If a model named in the text (the crane,
frog, water bomb, cat face, cup, dragon or kusudama) or a feature (half steps, half speed, key points, the step
diagrams, the views, paper patterns) goes, take it out here too.

## The fields that aren't per language

| Field | Value |
|---|---|
| Category | Education, in both stores |
| Privacy policy | The website's `/privacy` page: `https://skynab.github.io/Orikata/privacy` until there's a domain |
| Support (the App Store asks for one) | The website's `/faq` page, which gives the contact email once `VITE_CONTACT_EMAIL` is set |
| Contact email | The same address as `VITE_CONTACT_EMAIL` |
| Copyright (App Store) | © 2026 Zaro Software LLC |
| Data safety (Google Play), App Privacy (Apple) | No data collected, no tracking (`docs/launch-legal.md`) |
| Age rating | 4+ on Apple, Everyone on Google (`docs/launch-legal.md`) |
