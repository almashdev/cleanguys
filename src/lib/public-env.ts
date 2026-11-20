import 'server-only';

// The only values that reach the browser, read from the environment at run time (never baked into the build: the image
// is built once in CI without them, see docs/handoff/GO_LIVE.md). None is a secret. The bracket form keeps the bundler
// from replacing a name with its build-time value.
const e = (k: string): string => process.env[k] ?? '';
export interface PublicEnv { turnstile: string; supabaseUrl: string; supabaseAnon: string; stripePk: string }
export const publicEnv = (): PublicEnv => ({
  turnstile: e('TURNSTILE_SITE_KEY') || e('NEXT_PUBLIC_TURNSTILE_SITE_KEY'),
  supabaseUrl: e('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseAnon: e('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  stripePk: e('STRIPE_PUBLISHABLE_KEY') || e('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY')
});
