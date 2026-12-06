/**
 * Site settings that come from the deployment, not the code. Set them in a `.env.local` file (see
 * `.env.example`) or in the host's environment variables. Anything left empty is hidden.
 */
const env = import.meta.env;

/**
 * Whether this is the build for the Android and iOS apps (`npm run build:app`, Vite's `app` mode) rather than the
 * website's. The apps have no Donate, no Studio and no sign-in, whatever the settings say: see
 * docs/mobile-apps-plan.md.
 */
export const IS_APP: boolean = env.MODE === 'app';

export interface DonateOption {
  /** Amount in whole currency units, e.g. 5 for $5. Absent for "other amount". */
  amount?: number;
  /** A Stripe Payment Link (https://buy.stripe.com/...). */
  url: string;
}

const preset = (amount: number, url: string | undefined): DonateOption[] => (url ? [{ amount, url }] : []);

/**
 * Donation buttons, in order. Each is a Stripe Payment Link made in the Stripe dashboard. Never in the apps: Apple and
 * Google don't allow outside payment links.
 */
export const DONATE_OPTIONS: DonateOption[] = IS_APP
  ? []
  : [
      ...preset(3, env.VITE_DONATE_LINK_3),
      ...preset(5, env.VITE_DONATE_LINK_5),
      ...preset(10, env.VITE_DONATE_LINK_10),
      ...(env.VITE_DONATE_LINK_CUSTOM ? [{ url: env.VITE_DONATE_LINK_CUSTOM }] : []),
    ];

/** ISO currency of the preset amounts, used only to display them. */
export const DONATE_CURRENCY: string = env.VITE_DONATE_CURRENCY || 'USD';

/**
 * Where people write about their privacy (and anything else), shown in the privacy policy. Set it before publishing
 * the site or an app: the stores want a way to reach you. Left empty, the policy points to the store page instead.
 */
export const CONTACT_EMAIL: string = env.VITE_CONTACT_EMAIL || '';

/**
 * Whether the Studio, for designing models, is part of this build: its button in the gallery, its pages and the
 * privacy policy's mention of designs kept on the device. `VITE_STUDIO=on` or `off` decides. Left empty, it's on
 * under `npm run dev`, to work on it, and off in a build, so a launch build leaves it out unless asked for. Never in
 * the apps, whose web view can't save its exported files.
 */
export const STUDIO_ENABLED: boolean = !IS_APP && (env.VITE_STUDIO ? env.VITE_STUDIO === 'on' : env.DEV);
