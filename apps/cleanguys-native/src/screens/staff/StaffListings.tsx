import { Linking, Share, View } from 'react-native';
import { Button, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { ActForm, Page, Pill, Section, useRead, when } from './parts';

// The site's /staff/listings: ads and marketplace listings per service, to find contractors and to find clients. Each
// has a tracked link, so the leads and applications it brings are counted here.
interface Listing { id: string; number: string; audience: string; service: string; area: string | null; channel: string; title: string; body: string; link: string; status: string; posted_url: string | null; posted_at: string | null; renew_due: boolean; leads: number; applications: number }
interface Data { rows: Listing[]; services: Array<{ slug: string; name: string; crews: number; needs_contractors: boolean; contractor_listings: number; customer_listings: number }>; areas: Array<{ slug: string; name: string }> }
const CHANNELS = [['kijiji', 'Kijiji'], ['facebook_marketplace', 'Facebook Marketplace'], ['facebook_group', 'Facebook group'], ['craigslist', 'Craigslist'], ['nextdoor', 'Nextdoor'], ['indeed', 'Indeed'],
  ['google_business', 'Google Business Profile'], ['homestars', 'HomeStars'], ['instagram', 'Instagram'], ['google_ads', 'Google ad'], ['meta_ads', 'Meta ad'], ['other', 'Other']] as const;
const name = (c: string) => CHANNELS.find(([k]) => k === c)?.[1] ?? c;

export function StaffListings() {
  const r = useRead<Data>('listings'); const d = r.data;
  const need = (d?.services ?? []).filter((s) => s.needs_contractors);
  return (
    <Page title="Listings" sub="Write a listing or an ad for one service, post it on the marketplace by hand, and paste its address here. The link in it is tracked: leads and applications are counted per listing." {...r}>
      {d ? <>
        <Section title="Where we stand, per service" i={0}>
          {need.length ? <Note kind="warn">Contractors needed for: {need.map((s) => s.name).join(', ')}.</Note> : null}
          {d.services.map((s) => <P key={s.slug}>{`${s.name}: ${s.crews === 1 ? '1 active crew' : `${s.crews} active crews`}${s.needs_contractors ? ' (needs more)' : ''} · ${s.contractor_listings} listings for contractors · ${s.customer_listings} for clients`}</P>)}
        </Section>
        <Section title="Write a listing" i={1}>
          <ActForm name="draftListing" label="Write the draft" onDone={r.reload} fields={[
            { k: 'audience', label: 'For', type: 'select', options: [['contractor', 'Contractors (find crews)'], ['customer', 'Clients (find jobs)']] },
            { k: 'service', label: 'Service', type: 'select', options: d.services.map((s) => [s.slug, s.name] as const) },
            { k: 'area', label: 'Area', type: 'select', options: [['', 'All of the GTA'], ...d.areas.map((a) => [a.slug, a.name] as const)] },
            { k: 'channel', label: 'Where', type: 'select', options: CHANNELS }]} />
        </Section>
        <Section title={`Listings (${d.rows.length})`} i={2}>
          {d.rows.length === 0 ? <Empty title="No listing yet. Write the first one above." /> : d.rows.map((x) => (
            <View key={x.id} style={{ gap: space.s, paddingBottom: space.l }}>
              <P>{`${x.number} · ${x.audience === 'contractor' ? 'For contractors' : 'For clients'} · ${x.service}${x.area ? ` in ${x.area}` : ''} · ${name(x.channel)}`}</P>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}><Pill value={x.status} />{x.renew_due ? <Pill value="renew it" /> : null}</View>
              <P quiet>{`${x.leads} leads · ${x.applications} applications${x.posted_at ? ` · posted ${when(x.posted_at)}` : ''}`}</P>
              {x.status === 'ended' ? <P quiet>{x.title}</P> : (
                <ActForm name="saveListing" label="Save the text" kind="quiet" hidden={{ id: x.id }} onDone={r.reload} fields={[{ k: 'title', label: 'Title', init: x.title, max: 120 }, { k: 'body', label: 'Text', type: 'area', init: x.body, max: 4000 }]} />)}
              <P quiet>Link to put in the listing: {x.link}</P>
              <Button kind="quiet" title="Share the text and link" onPress={() => Share.share({ message: `${x.title}\n\n${x.body}\n\n${x.link}` })} />
              {x.status === 'draft' ? <ActForm name="saveListing" label="Mark as posted" hidden={{ id: x.id, status: 'posted' }} onDone={r.reload} fields={[{ k: 'posted_url', label: 'Address of the live listing', type: 'url', placeholder: 'https://' }]} />
                : x.status === 'posted' ? <>
                  {x.posted_url ? <Button kind="quiet" title={`Open the live listing ${x.number}`} onPress={() => Linking.openURL(x.posted_url!)} /> : null}
                  <ActForm name="saveListing" label="I renewed it" kind="quiet" hidden={{ id: x.id, status: 'renewed' }} onDone={r.reload} />
                  <ActForm name="saveListing" label="End it" kind="quiet" hidden={{ id: x.id, status: 'ended' }} onDone={r.reload} />
                </> : null}
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
