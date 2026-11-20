import { ActionForm } from '@/features/staff/ActionForm';
import { Card, Empty, PageTitle, when } from '@/features/staff/ui';
import { CopyTag } from '@/features/checks/CopyTag';
import { door } from '@/lib/db';
import { confirmWorkChat } from '@/server/actions/staff';
import { requireStaff } from '@/server/session';

interface Chats { tag: string; admin: boolean; groups: Array<{ grp: string; title: string; url: string | null; joined_at: string | null }> }

// The Work chats step: join the WhatsApp groups and set the member tag, so everyone knows who is who.
export default async function WorkChats() {
  const me = await requireStaff('/staff/work-chats');
  const c = await door<Chats>(me, 'staff_read', 'work_chats');
  return (
    <>
      <PageTitle title="Work chats" sub="Day to day questions run in our WhatsApp groups. Join each group below and set your member tag in it, so everyone sees your name and role." />
      <div className="space-y-6">
        <Card title="Your member tag"><p className="mb-3 text-sm text-slate-700">In each group: tap the group name, then your own name, then Member tag, and paste this.</p><CopyTag tag={c.tag} /></Card>
        {c.groups.map((g) => (
          <Card key={g.grp} title={g.title}>
            {g.joined_at ? <p className="text-sm text-emerald-800" data-saved>Joined and tagged {when(g.joined_at)}.</p> : null}
            {g.url ? <p className="mb-4 text-sm"><a className="font-semibold text-teal-800 underline" href={g.url} target="_blank" rel="noopener noreferrer">Open the {g.title.toLowerCase()} invite</a></p>
              : <Empty>{c.admin ? 'Paste this group\'s invite link in Settings, section staff.' : 'The invite link is not set yet. An Admin was asked to add it.'}</Empty>}
            {g.url && !g.joined_at ? (
              <ActionForm action={confirmWorkChat} label="Confirm" hidden={{ grp: g.grp }}>
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="joined" className="h-5 w-5" />I joined the group</label>
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold"><input type="checkbox" name="tag_set" className="h-5 w-5" />I set my member tag</label>
              </ActionForm>) : null}
          </Card>))}
      </div>
    </>
  );
}
