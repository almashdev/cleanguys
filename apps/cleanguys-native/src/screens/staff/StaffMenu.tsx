import { Empty } from '@almash/kit/native-app/ui';
import { menuFor } from '../../api/staff';
import { Go, Page, Section, useMe, useOpen } from './parts';

// The site's staff menu (features/staff/Shell.tsx) as the More tab: every page the role may open, each on its native
// screen. Pages other slices own appear as soon as their screens are in the app.
export function StaffMenu() {
  const me = useMe(); const open = useOpen();
  const items = menuFor(me?.role ?? null).map((m) => ({ ...m, go: open(m.href) })).filter((m) => m.go);
  return (
    <Page title="Staff portal" sub={me ? `Signed in as ${me.name}.` : undefined} loading={!me}>
      <Section title="Pages">
        {items.length === 0 ? <Empty title="No page yet." /> : items.map((m) => <Go key={m.href} title={m.label} onPress={m.go!} />)}
      </Section>
    </Page>
  );
}
