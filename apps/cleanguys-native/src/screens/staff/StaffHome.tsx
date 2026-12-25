import { View } from 'react-native';
import { Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { ActForm, Go, Page, Section, Tiles, useMe, useOpen, useRead, when } from './parts';

// The site's /staff (Overview): what needs you now. Each section has its own fallback, so one read that fails leaves
// the rest of the page.
interface Overview { open_leads: number; unassigned_leads: number; quotes_open: number; jobs_today: number; open_todos: number; my_todos: number; overdue_todos: number; requests_today: number; visitors_now: number; emails_failed: number }
interface Todo { id: string; title: string; detail: string | null; due_at: string | null; url: string | null; overdue: boolean; assignee_name: string | null }
interface Activity { id: number; at: string; summary: string; url: string | null }
const ZERO: Overview = { open_leads: 0, unassigned_leads: 0, quotes_open: 0, jobs_today: 0, open_todos: 0, my_todos: 0, overdue_todos: 0, requests_today: 0, visitors_now: 0, emails_failed: 0 };

export function StaffHome() {
  const me = useMe(); const open = useOpen();
  const o = useRead<Overview>('overview'); const t = useRead<Todo[]>('todos'); const a = useRead<Activity[]>('activity');
  const sales = me?.role === 'admin' || me?.role === 'sales';
  const missed = [o.error ? 'the counts' : '', t.error ? 'Next up' : '', a.error ? 'the latest activity' : ''].filter(Boolean);
  const v = o.data ?? ZERO;
  const link = (path: string, ok = true) => (ok ? open(path) ?? undefined : undefined);
  return (
    <Page title="Overview" sub="What needs you now. This page updates by itself." loading={o.loading && t.loading && a.loading}>
      {missed.length ? <Note kind="warn">Not loaded this time: {missed.join(', ')}. The page tries again in a moment.</Note> : null}
      <Tiles items={[
        { label: 'Requests today', value: v.requests_today, go: link('/staff/leads', sales) },
        { label: 'Leads with no owner', value: v.unassigned_leads, go: link('/staff/leads?who=unassigned', sales) },
        { label: 'Open To-dos', value: v.open_todos, go: link('/staff/todos') },
        { label: 'Visitors on the site now', value: v.visitors_now, go: link('/staff/visitors', sales) },
        { label: 'Open leads', value: v.open_leads },
        { label: 'Quote requests open', value: v.quotes_open },
        { label: 'Jobs today', value: v.jobs_today },
        { label: 'Overdue To-dos', value: v.overdue_todos, go: link('/staff/todos') }
      ]} />
      <Section title="Next up" i={1} right={open('/staff/todos') ? <Go title="All To-dos" onPress={open('/staff/todos')!} /> : undefined}>
        {(t.data ?? []).length === 0 ? <Empty title="Nothing waiting." body="New requests appear here the moment they arrive." /> : (t.data ?? []).slice(0, 8).map((x) => (
          <View key={x.id} style={{ gap: space.s }}>
            {open(x.url) ? <Go title={x.title} detail={[x.detail, x.due_at ? `due ${when(x.due_at)}` : '', x.overdue ? 'overdue' : ''].filter(Boolean).join(' · ')} onPress={open(x.url)!} />
              : <><P>{x.title}</P><P quiet>{[x.detail, x.due_at ? `due ${when(x.due_at)}` : '', x.overdue ? 'overdue' : ''].filter(Boolean).join(' · ')}</P></>}
            <ActForm name="closeTodo" label="Done" kind="quiet" hidden={{ id: x.id }} onDone={() => { t.reload(); o.reload(); }} />
          </View>
        ))}
      </Section>
      <Section title="Latest activity" i={2}>
        {(a.data ?? []).length === 0 ? <Empty title="Activity shows here as requests and messages come in." /> : (a.data ?? []).slice(0, 10).map((x) => {
          const go = sales ? open(x.url) : null;
          return go ? <Go key={x.id} title={x.summary} detail={when(x.at)} onPress={go} /> : <View key={x.id}><P quiet>{when(x.at)}</P><P>{x.summary}</P></View>;
        })}
      </Section>
    </Page>
  );
}
