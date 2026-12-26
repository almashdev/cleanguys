import Link from 'next/link';
import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { Listed } from '@/features/staff/Listed';
import { door, showable } from '@/lib/db';
import { saveGamePrize, useGameCode } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';
import { COPY } from '@/features/staff-ops/copy';

// Prize games (migration 0024): the codes visitors claimed (Admin and Sales), and the prize table (Admin).
interface Claim { code: string; first_name: string; email: string; phone: string | null; prize: string; claimed_at: string; expires_at: string; used_at: string | null; lead_id: string | null }
interface Prize { key: string; label: string; short: string; weight: number; active: boolean; replay: boolean; rare: boolean }
interface Prizes { prizes: Prize[]; plays_30d: number; claims_30d: number }

export default async function Games() {
  const me = await requireStaff('/staff/games');
  let claims: Claim[] = [], refused = '';
  try { claims = await door<Claim[]>(me, 'staff_read', 'game_claims'); } catch (e) { refused = showable(e); }
  const prizes = me.role === 'admin' ? await door<Prizes>(me, 'admin_read', 'game_prizes') : null;
  const total = prizes ? prizes.prizes.filter((p) => p.active).reduce((a, p) => a + p.weight, 0) : 0;
  return (
    <>
      <PageTitle title={COPY.games.title} sub={COPY.games.sub} />
      {refused ? <Empty>{refused}</Empty> : (
        <Card title={`${claims.length} codes`}>
          {claims.length === 0 ? <Empty>{COPY.games.empty}</Empty> : (
            <Listed id="game-codes" filters={['Prize', 'State']} by={claims.map((c) => ({ Name: c.first_name, Added: when(c.claimed_at), Prize: c.prize, State: c.used_at ? 'Used' : 'Not used' }))}><ul className="divide-y divide-slate-100">
              {claims.map((c) => (
                <li key={c.code} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <span>
                    <strong className="font-mono">{c.code}</strong> {c.prize} for {c.first_name}
                    {c.lead_id ? <> · <Link className="underline" href={`/staff/leads/${c.lead_id}`}>Open the lead</Link></> : null}
                    <span className="block text-xs text-slate-700">Claimed {when(c.claimed_at)} · good until {when(c.expires_at)}{c.used_at ? ` · used ${when(c.used_at)}` : ''}</span>
                  </span>
                  {c.used_at ? null : <ActionForm action={useGameCode} label="Mark used" tone="quiet" hidden={{ code: c.code }} />}
                </li>
              ))}
            </ul></Listed>
          )}
        </Card>
      )}
      {prizes ? (
        <Card title={`Prizes · ${prizes.plays_30d} plays and ${prizes.claims_30d} codes in 30 days`}>
          <p className="mb-3 text-sm text-slate-700">{COPY.games.prizes.replace('{total}', String(total))}</p>
          <ul className="divide-y divide-slate-100">
            {prizes.prizes.map((z) => (
              <li key={z.key} className="py-3">
                <ActionForm action={saveGamePrize} label="Save" tone="quiet" hidden={{ key: z.key }}>
                  <label className="text-sm font-semibold" htmlFor={`l_${z.key}`}>Prize
                    <input id={`l_${z.key}`} name="label" defaultValue={z.label} className="mt-1 block min-h-11 w-40 rounded-md border border-slate-300 px-2 text-sm" /></label>
                  <label className="text-sm font-semibold" htmlFor={`w_${z.key}`}>Weight{total && z.active ? ` (${Math.round((z.weight / total) * 100)}%)` : ''}
                    <input id={`w_${z.key}`} name="weight" type="number" min={0} max={1000} defaultValue={z.weight} className="mt-1 block min-h-11 w-24 rounded-md border border-slate-300 px-2 text-sm" /></label>
                  <label className="text-sm font-semibold" htmlFor={`a_${z.key}`}>On
                    <select id={`a_${z.key}`} name="active" defaultValue={String(z.active)} className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-2 text-sm"><option value="true">On</option><option value="false">Off</option></select></label>
                </ActionForm>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm"><Link className="underline" href="/?preview=game">Preview the game</Link> (nothing is recorded).</p>
        </Card>
      ) : null}
    </>
  );
}
