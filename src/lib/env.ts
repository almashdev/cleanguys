import 'server-only';

// Server-side settings from the environment. Names only: values live in the server's env file, never in the repo.
// Prices, limits and wording are NOT here: they are rows in app.settings.
const e = process.env;
const need = (k: string): string => {
  const v = e[k];
  if (!v) throw new Error(`Missing environment value ${k}`);
  return v;
};

export const env = {
  slug: 'cleanguys' as const,
  isProd: e.NODE_ENV === 'production',
  appEnv: e.APP_ENV ?? 'development',
  version: e.APP_VERSION ?? 'dev',
  siteOrigin: (e.SITE_ORIGIN ?? 'https://cleanguys.ca').replace(/\/$/, ''),
  databaseUrl: () => need('DATABASE_URL'),
  sessionSecret: () => need('SESSION_SECRET'),
  hubInternalUrl: () => need('HUB_INTERNAL_URL'),
  hubPublicUrl: e.HUB_PUBLIC_URL ?? 'https://hub.almash.ca',
  hubIssuer: e.HUB_ISSUER ?? 'https://hub.almash.ca',
  /** key id to secret, hub to this app (two ids during a rotation). A missing secret fails closed. */
  internalKeys: (): Record<string, string | undefined> => {
    const out: Record<string, string | undefined> = {};
    if (e.INTERNAL_KEY_ID) out[e.INTERNAL_KEY_ID] = e.INTERNAL_KEY_SECRET;
    if (e.INTERNAL_KEY_ID_NEXT) out[e.INTERNAL_KEY_ID_NEXT] = e.INTERNAL_KEY_SECRET_NEXT;
    return out;
  },
  toHub: { keyId: e.HUB_KEY_ID, secret: e.HUB_KEY_SECRET },
  tickSecret: e.TICK_SECRET,
  rateSalt: e.RATE_SALT ?? 'dev-salt',
  turnstileSecret: e.TURNSTILE_SECRET,
  /** The Google Cloud project number linked in Play Console (not a secret): the app's Play Integrity request names it. */
  playProjectNumber: /^\d{6,20}$/.test(e.GOOGLE_CLOUD_PROJECT_NUMBER ?? '') ? e.GOOGLE_CLOUD_PROJECT_NUMBER! : null,
  emailProvider: (e.APP_ENV === 'production' && e.EMAIL_PROVIDER === 'fake' ? undefined : e.EMAIL_PROVIDER) ?? (e.NODE_ENV === 'production' ? 'live' : 'fake'),
  /** The forecast for outdoor jobs: Environment Canada, a fake in tests, or off (WEATHER_PROVIDER). */
  weatherProvider: e.WEATHER_PROVIDER ?? (e.NODE_ENV === 'production' && (e.APP_ENV ?? '') !== 'test' ? 'live' : 'fake'),
  /** Browsers driven by a test may load the site: never in production. */
  allowHeadless: e.ALLOW_HEADLESS === '1' && e.APP_ENV !== 'production',
  secureCookies: e.INSECURE_COOKIES !== '1' || e.APP_ENV === 'production'
};
