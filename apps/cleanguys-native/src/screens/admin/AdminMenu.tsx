import { Empty } from '@almash/kit/native-app/ui';
import { Go, Page, Section, useMe, useOpen } from '../staff/parts';
import { useAdminRead } from './parts';

// The Admin menu: the site's Admin sidebar and the Admin entries of the staff menu, each on its native screen.
export function AdminMenu() {
  const me = useMe(); const open = useOpen();
  const r = useAdminRead<{ nav: Array<{ href: string; label: string }> }>('nav');
  const items = (r.data?.nav ?? []).map((m) => ({ ...m, go: open(m.href) })).filter((m) => m.go);
  return (
    <Page title="CleanGuys Admin" sub={me ? `Signed in as ${me.name}.` : undefined} {...r}>
      <Section title="Pages">{items.length === 0 ? <Empty title="No page yet." /> : items.map((m) => <Go key={m.href} title={m.label} onPress={m.go!} />)}</Section>
    </Page>
  );
}
