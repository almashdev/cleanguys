import { Linking, View } from 'react-native';
import { Button, Empty, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { ActForm, Page, Pill, Section, useRead } from './parts';

// The site's /staff/social (almash REQ-008): next month's posts wait here for Sales to edit, write again, approve or set
// aside; a post is marked posted only after approval.
interface Post { id: string; channel: string; day: string; time: string; pillar: string; format: string; caption: string; path: string | null; status: string; by: string | null; posted_url: string | null }
interface Data { month: string; months: string[]; counts: Record<string, number>; formats: Record<string, number>; rows: Post[] }
const CHANNEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', linkedin: 'LinkedIn', x: 'X' };
const FORMAT: Record<string, string> = { photo: 'Photo', carousel: 'Carousel', video: 'Video' };
const STATE: Record<string, string> = { draft: 'to approve', approved: 'approved', rejected: 'not used', posted: 'posted' };

export function StaffSocial() {
  const r = useRead<Data>('social'); const d = r.data;
  const drafts = (d?.rows ?? []).filter((x) => x.status === 'draft');
  return (
    <Page title="Social plan" sub="Next month's posts are written on the plan day for each channel. Edit, write again, approve or set aside each one. Post the approved ones at their time, then paste the link here." {...r}>
      {d ? <>
        <Section title={`Month of ${d.month}`} i={0}>
          <P>{`${d.counts.draft ?? 0} to approve · ${d.counts.approved ?? 0} approved · ${d.counts.posted ?? 0} posted`}</P>
          {drafts.length > 1 ? <ActForm name="decideSocial" label={`Approve all ${drafts.length} drafts`} hidden={{ id: drafts[0]!.id, do: 'approve_all' }} onDone={r.reload} /> : null}
        </Section>
        <Section title={`Posts (${d.rows.length})`} i={1}>
          {d.rows.length === 0 ? <Empty title="No plan for this month yet. You get an alert and a To-do when it is ready." /> : d.rows.map((x) => (
            <View key={x.id} style={{ gap: space.s, paddingBottom: space.l }}>
              <P>{`${x.day} at ${x.time} · ${CHANNEL[x.channel] ?? x.channel} · ${FORMAT[x.format] ?? x.format} · ${x.pillar}`}</P>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Pill value={STATE[x.status] ?? x.status} /></View>
              {x.status === 'posted' ? <P>{x.caption}</P> : (
                <ActForm name="decideSocial" label="Save the edit" kind="quiet" hidden={{ id: x.id, do: 'save' }} onDone={r.reload} fields={[{ k: 'caption', label: 'Caption', type: 'area', init: x.caption, max: 2200 }]} />)}
              {x.status === 'draft' || x.status === 'rejected' ? <>
                <ActForm name="decideSocial" label="Approve" hidden={{ id: x.id, do: 'approve' }} onDone={r.reload} />
                <ActForm name="decideSocial" label="Write it again" kind="quiet" hidden={{ id: x.id, do: 'regenerate' }} onDone={r.reload} />
              </> : null}
              {x.status === 'draft' || x.status === 'approved' ? <ActForm name="decideSocial" label="Do not use" kind="quiet" hidden={{ id: x.id, do: 'reject' }} onDone={r.reload} /> : null}
              {x.status === 'approved' ? <ActForm name="decideSocial" label="Mark as posted" hidden={{ id: x.id, do: 'posted' }} onDone={r.reload} fields={[{ k: 'url', label: 'Link to the post (optional)', type: 'url', placeholder: 'https://' }]} /> : null}
              {x.posted_url ? <Button kind="quiet" title={`See the ${CHANNEL[x.channel] ?? x.channel} post`} onPress={() => Linking.openURL(x.posted_url!)} /> : null}
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
