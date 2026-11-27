import '@almash/kit/learn/learn.css';
import { AdminEmailRules, type EmailRuleRow } from '@almash/kit/ui';
import { ActionForm } from '@/features/staff/ActionForm';
import { emailRuleSet } from '@/server/actions/heal';
import { server } from '@/lib/db';
import { Card, PageTitle, when } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { approveLegal, saveSetting } from '@/server/actions/staff';
import { requireAdmin } from '@/server/session';

interface Setting { key: string; value: unknown; section: string; label: string; hint: string | null; updated_at: string }
interface Legal { slug: string; version: number; title: string; approved_at: string | null }
const SECTIONS: Record<string, string> = { business: 'Business', email: 'Email', leads: 'Leads and follow-up', security: 'Limits', visitors: 'Visitors', services: 'Services and prices', search: 'Search pages', careers: 'Careers', privacy: 'Privacy', reviews: 'Reviews' };

// Settings: every price, limit and wording an Admin may change. Each change is written to the audit log with the old
// and the new value. Staff roles other than Admin have no settings page (nothing here is role-specific).
export default async function Settings() {
  const me = await requireAdmin('/admin/settings');
  const [settings, legal, emailRules] = await Promise.all([door<Setting[]>(me, 'admin_read', 'settings'), door<Legal[]>(me, 'admin_read', 'legal'), server<EmailRuleRow[]>('kit_admin_email_rules_read', { p_by: me.id })]);
  const bySection = new Map<string, Setting[]>();
  for (const s of settings) bySection.set(s.section, [...(bySection.get(s.section) ?? []), s]);
  return (
    <>
      <PageTitle title="Settings" sub="Changes apply at once and are recorded in the audit log." />
      <div className="space-y-6">
        <AdminEmailRules rows={emailRules} set={emailRuleSet} />
        {[...bySection].map(([section, rows]) => (
          <Card key={section} title={SECTIONS[section] ?? section}>
            <ul className="divide-y divide-slate-100">
              {rows.map((s) => (
                <li key={s.key} className="py-3">
                  <ActionForm action={saveSetting} label="Save" tone="quiet" hidden={{ key: s.key, nullable: s.value === null ? '1' : '0' }}>
                    <label className="w-full min-w-0 flex-1 text-sm font-semibold sm:w-auto sm:min-w-[16rem]" htmlFor={`s_${s.key}`}>{s.label}{s.hint ? <span className="block font-normal text-slate-700">{s.hint}</span> : null}</label>
                    {typeof s.value === 'boolean'
                      ? <select id={`s_${s.key}`} name="value" defaultValue={String(s.value)} className="min-h-11 rounded-md border border-slate-300 bg-white px-2 text-sm"><option value="true">On</option><option value="false">Off</option></select>
                      : <input id={`s_${s.key}`} name="value" defaultValue={s.value === null ? '' : String(s.value)} className="min-h-11 w-72 max-w-full rounded-md border border-slate-300 px-2 text-sm" />}
                  </ActionForm>
                </li>
              ))}
            </ul>
          </Card>
        ))}
        <Card title="Terms and privacy">
          <ul className="divide-y divide-slate-100">
            {legal.map((l) => (
              <li key={`${l.slug}-${l.version}`} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <span><a className="font-semibold underline" href={`/${l.slug}`}>{l.title}</a>, version {l.version}{l.approved_at ? ` · approved ${when(l.approved_at)}` : ' · draft, waiting for approval'}</span>
                {l.approved_at ? null : <ActionForm action={approveLegal} label="Approve" hidden={{ slug: l.slug, version: String(l.version) }} />}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
