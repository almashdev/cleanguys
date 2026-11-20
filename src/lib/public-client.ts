// The browser's side of src/lib/public-env.ts: the public values the server wrote into the page's head at run time
// (the cg-env meta tag, src/lib/client-error/DomGuard.tsx). Nothing here is read from the build.
export interface PublicClientEnv { turnstile: string; supabaseUrl: string; supabaseAnon: string }
const EMPTY: PublicClientEnv = { turnstile: '', supabaseUrl: '', supabaseAnon: '' };
let cached: PublicClientEnv | null = null;
export function publicClientEnv(): PublicClientEnv {
  if (typeof document === 'undefined') return EMPTY;
  if (cached) return cached;
  try { cached = { ...EMPTY, ...(JSON.parse(document.querySelector('meta[name="cg-env"]')?.getAttribute('content') ?? '{}') as Partial<PublicClientEnv>) }; } catch { cached = EMPTY; }
  return cached;
}
