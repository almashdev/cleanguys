import 'server-only';
import { spendGuard } from '@almash/kit/ai/spend';
import type { AiSpend } from '@almash/kit/ai';
import { server } from '@/lib/db';

// REQ-107: the kit's AI spend guard on this brand's database (migration 0081), reached through public.server.
type Row = Parameters<AiSpend['record']>[0];
export const aiSpend: AiSpend = {
  stopped: spendGuard(() => server<{ stopped?: boolean }>('ai_spend')),
  record: (r: Row) => { void server('ai_served_add', r).catch(() => undefined); }
};
