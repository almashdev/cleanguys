import { View } from 'react-native';
import { Badge, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { Page, Section } from '../staff/parts';
import { AdminForm, useAdminRead } from './parts';
import { meridiem } from '../../ui/month';

// The site's /admin/self-healing (kit heal): what needs an Admin (what was tried, Resolve, Save as fix), what is being
// fixed, what was fixed this week, the fix library (Switch off, Switch on), crawlers and the server's last report.
// The words are the kit page's (@almash/kit/heal/ui).
interface Incident { id: string; number: number; title: string; detail: string | null; money: boolean; escalation_reason: string | null; attempts: number; last_seen: string; healed_at: string | null; healed_by: string | null; resolution_note: string | null;
  tried: Array<{ at: string; action: string; playbook: string | null; result: string; verified: boolean | null }> }
interface Data {
  counts: { open: number; escalated: number; healed_7d: number; healed_by_playbook_7d: number; attempts_7d: number };
  needs: Incident[]; fixing: Incident[]; fixed: Incident[];
  playbooks: Array<{ id: string; title: string; action_label: string; enabled: boolean; successes: number; failures: number; disabled_reason: string | null }>;
  actions: Array<{ key: string; label: string }>;
  crawlers?: { day: Array<{ engine: string; hits: number; avg_ms: number; e5xx: number; slow: number }>; failing: Array<{ path: string; status: number; count: number; last: string }>; days: Array<{ day: string; hits: number; e5xx: number }> };
  verdict: string | null;
  server: { reported_at: string | null; web_tag: string | null; web_health: string | null; disk_pct: number | null; cert_days: number | null };
  note: string;
}
const when = (iso: string | null) => (iso ? meridiem(new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })) : '');

export function AdminSelfHealing() {
  const r = useAdminRead<Data>('heal'); const d = r.data; const c = d?.counts;
  return (
    <Page title="Self-healing" sub="The site fixes its own problems from this library of fixes. What it cannot fix is listed first, with what was tried. Money is never fixed automatically." {...r}>
      {d && c ? <>
        <P>{`${c.escalated} need you, ${c.open} being fixed, ${c.healed_7d} fixed this week (${c.healed_by_playbook_7d} by a fix), ${c.attempts_7d} fixes run this week.`}</P>
        <Section title="Needs you" i={0}>
          {d.needs.length === 0 ? <P quiet>Nothing. Every problem this week cleared by itself or with a fix.</P> : d.needs.map((i) => (
            <View key={i.id} style={{ gap: space.s, paddingBottom: space.l }}>
              <P>{`#${i.number} ${i.title}`}</P>{i.money ? <Badge kind="bad">money</Badge> : null}
              {i.escalation_reason ? <P>{i.escalation_reason}</P> : null}
              {i.detail ? <P quiet>{i.detail}</P> : null}
              {i.tried.length ? i.tried.map((t, n) => <P key={n} quiet>{`${when(t.at)}: ${t.playbook ?? t.action} (${t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})`}</P>) : <P quiet>Nothing tried yet.</P>}
              <AdminForm name="healResolve" label="Resolve" kind="quiet" hidden={{ incident: i.id }} onDone={r.reload} fields={[{ k: 'note', label: 'What fixed it', max: 1000, need: 'what fixed it' }]} />
              {i.money ? null : <AdminForm name="healSaveFix" label="Save as fix" hidden={{ incident: i.id }} onDone={r.reload}
                fields={[{ k: 'action', label: 'Fix to run next time', type: 'select', init: '', need: 'a fix', options: [['', 'Choose a fix'], ...d.actions.map((a) => [a.key, a.label] as const)] }]} />}
            </View>))}
        </Section>
        <Section title="Being fixed" i={1}>
          {d.fixing.length === 0 ? <P quiet>Nothing right now.</P> : d.fixing.map((i) => <P key={i.id}>{`#${i.number} ${i.title} (${i.attempts} tried, last seen ${when(i.last_seen)})`}</P>)}
        </Section>
        <Section title="Fixed in the last 7 days" i={2}>
          {d.fixed.length === 0 ? <P quiet>Nothing needed fixing.</P> : d.fixed.map((i) => <P key={i.id}>{`#${i.number} ${i.title} (${i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}, ${when(i.healed_at)})`}</P>)}
        </Section>
        <Section title="Fix library" i={3}>
          {d.playbooks.map((p) => (
            <View key={p.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{p.title}</P><P quiet>{`${p.action_label}; ${p.successes} fixed, ${p.failures} failed${p.disabled_reason ? `; ${p.disabled_reason}` : ''}`}</P>
              <AdminForm name="healToggle" label={p.enabled ? 'Switch off' : 'Switch on'} kind="quiet" hidden={{ id: p.id, enabled: p.enabled ? 'false' : 'true' }} onDone={r.reload} />
            </View>))}
        </Section>
        {d.crawlers ? <Section title="Search engine crawlers (24 hours)" i={4}>
          {d.verdict ? <P>{d.verdict}</P> : null}
          {d.crawlers.day.map((x) => <P key={x.engine} quiet>{`${x.engine === 'google' ? 'Googlebot' : 'Bingbot'}: ${x.hits} visits, ${x.avg_ms} ms on average, ${x.e5xx} server errors, ${x.slow} slow`}</P>)}
          {d.crawlers.failing.map((f) => <P key={`${f.status} ${f.path}`} quiet>{`${f.path}: ${f.count} answers ${f.status}, last ${when(f.last)}`}</P>)}
          {d.crawlers.days.length ? <P quiet>{`Googlebot by day: ${d.crawlers.days.map((x) => `${x.day} ${x.hits} visits, ${x.e5xx} errors`).join('; ')}`}</P> : null}
          <P quiet>Counted at the server for crawlers verified by their address. Answers Cloudflare served from its cache do not reach the server.</P>
        </Section> : null}
        <Section title="The server" i={5}>
          {d.server.reported_at ? <P>{`Last report ${when(d.server.reported_at)}: build ${d.server.web_tag ?? 'unknown'}, ${d.server.web_health ?? 'health unknown'}, disk ${d.server.disk_pct ?? '?'}% used, certificate ${d.server.cert_days ?? '?'} days left.`}</P>
            : <P quiet>The heal agent on the server has not reported yet. Server fixes wait until it does.</P>}
          <P quiet>{d.note}</P>
        </Section>
      </> : null}
    </Page>
  );
}
