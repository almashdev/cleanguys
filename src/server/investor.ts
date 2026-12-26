import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { investorCookie, investorFeed, investorLibrary, investorMe, investorNoticesRead, type FeedItem, type InvestorDeps, type InvestorMe, type Library } from '@almash/kit/investor';
import type { DeckUpdate } from '@almash/kit/learn';
import updates from '@/content/deck-updates.json';
import { investorEntry } from '@/lib/db';
import { env } from '@/lib/env';
import { THEME } from '@/emails/theme';
import { LEGAL_LINE } from '@/features/mobile/slices/partner-code';
import { requireAdmin } from '@/server/session';

// The investor portal (kit investor; reference platform release 50, 4300 and 4301): CleanGuys's own documents and
// release notes only. The database decides everything through app.investor(p_name, p).
export const BUSINESS = 'CleanGuys';
const SISTERS = ['CarmaCars', 'Ajar', 'EJAR', 'Boook', 'BuyBack', 'CleanGuys', 'Clean Guys', 'TokenRocket', 'PiggyBank', 'Zillions', 'AdRunners', 'Almash'].filter((b) => b !== 'CleanGuys' && b !== 'Clean Guys');
let deps: InvestorDeps | null = null;
export function investorDeps(): InvestorDeps {
  deps ??= {
    slug: env.slug, base: '/investor', secure: env.siteOrigin.startsWith('https://'),
    fileSecret: (process.env.FILE_LINK_SECRET ?? '').trim() || env.sessionSecret(),
    brand: { name: BUSINESS, origin: env.siteOrigin, accent: THEME.teal, accentText: '#ffffff', footer: LEGAL_LINE, contactEmail: 'investors@cleanguys.ca' },
    call: <T,>(name: string, p: Record<string, unknown>) => investorEntry<T>(name, p)
  };
  return deps;
}
export async function requireInvestorAdmin(): Promise<string> { return (await requireAdmin('/admin/investors')).id; }
export const currentInvestor = cache(async (): Promise<{ me: InvestorMe; cookie: string } | null> => {
  const cookie = (await cookies()).get(investorCookie(investorDeps()))?.value ?? null;
  const me = await investorMe(investorDeps(), cookie);
  return me && cookie ? { me, cookie } : null;
});
export async function requireInvestor(): Promise<{ me: InvestorMe; cookie: string }> {
  const s = await currentInvestor();
  if (!s) redirect('/investor/sign-in');
  return s;
}
export const readLibrary = (cookie: string): Promise<Library> => investorLibrary(investorDeps(), cookie);
export const markNoticesRead = (cookie: string): Promise<void> => investorNoticesRead(investorDeps(), cookie);
export const investorFeedItems = (): FeedItem[] => investorFeed(updates as DeckUpdate[], { brands: SISTERS });
