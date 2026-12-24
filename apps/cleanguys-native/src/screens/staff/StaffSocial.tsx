import { Linking, View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { ACTION_WORDS, SOCIAL_EMPTY, SOCIAL_INTRO, STATE_WORDS, channelName, formatName, monthName, planSummary, postActions, type SocialPlan } from '@almash/kit/social/model';
import { ActForm, Page, Pill, Section, useRead } from './parts';

// The site's /staff/social (almash REQ-008, built once in the kit: REQ-078): next month's posts wait here for Sales to
// edit, write again, approve or set aside; a post is marked posted only after approval. Words and rules: kit social/model.
export function StaffSocial() {
  const r = useRead<SocialPlan>('social'); const d = r.data;
  const drafts = (d?.rows ?? []).filter((x) => x.status === 'draft');
  return (
    <Page title="Social plan" sub={SOCIAL_INTRO} {...r}>
      {d ? <>
        <Section title={monthName(d.month)} i={0}>
          <P>{planSummary(d)}</P>
          {drafts.length > 1 ? <ActForm name="decideSocial" label={`Approve all ${drafts.length} drafts`} hidden={{ id: drafts[0]!.id, do: 'approve_all' }} onDone={r.reload} /> : null}
        </Section>
        <Section title={`Posts (${d.rows.length})`} i={1}>
          {d.rows.length === 0 ? <Empty title={SOCIAL_EMPTY} /> : d.rows.map((x) => {
            const acts = postActions(x.status);
            return (
              <View key={x.id} style={{ gap: space.s, paddingBottom: space.l }}>
                <P>{`${x.day} at ${x.time} · ${channelName(x.channel)} · ${formatName(x.format)} · ${x.pillar}`}</P>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Pill value={STATE_WORDS[x.status] ?? x.status} /></View>
                {acts.includes('save') ? (
                  <ActForm name="decideSocial" label={ACTION_WORDS.save} kind="quiet" hidden={{ id: x.id, do: 'save' }} onDone={r.reload} fields={[{ k: 'caption', label: 'Caption', type: 'area', init: x.caption, max: 2200 }]} />
                ) : <P>{x.caption}</P>}
                {acts.filter((a) => a === 'approve' || a === 'regenerate' || a === 'reject').map((a) => (
                  <ActForm key={a} name="decideSocial" label={ACTION_WORDS[a]} kind={a === 'approve' ? undefined : 'quiet'} hidden={{ id: x.id, do: a }} onDone={r.reload} />))}
                {acts.includes('posted') ? <ActForm name="decideSocial" label={ACTION_WORDS.posted} hidden={{ id: x.id, do: 'posted' }} onDone={r.reload} fields={[{ k: 'url', label: 'Link to the post (optional)', type: 'url', placeholder: 'https://' }]} /> : null}
                {x.posted_url ? <Button kind="quiet" title={`See the ${channelName(x.channel)} post`} onPress={() => Linking.openURL(x.posted_url!)} /> : null}
              </View>);
          })}
        </Section>
      </> : null}
    </Page>
  );
}
