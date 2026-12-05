import 'server-only';
import { runGscSyncNow, type GscConfig, type GscSummary } from '@almash/kit/seo';
import { env } from '@/lib/env';

// Google Search Console (kit runGscSync over fetch). IndexNow stays in src/server/tick.ts (0006).
export const gscConfig = (origin: string): GscConfig => ({
  keys: process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET ? { id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET } : null,
  origin, callbackUrl: `${origin.replace(/\/$/, '')}/staff/seo/callback`, inspectRoom: 40
});

export async function gscSync(db: { begin(): Promise<{ due: boolean }>; finish(p: Record<string, unknown>): Promise<unknown> }): Promise<GscSummary> {
  return runGscSyncNow(gscConfig(env.siteOrigin), db);
}
