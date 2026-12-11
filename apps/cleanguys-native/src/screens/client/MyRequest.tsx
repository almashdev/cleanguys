import { Card, H1, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { longDay } from '../../api/client';
import { Facts, Loaded, cl, useLoad } from './parts';

const STATUS: Record<string, { label: string; next: string }> = {
  requested: { label: 'Received', next: 'We are preparing your quote. You will get it by email within one business day.' },
  quoted: { label: 'Quote sent', next: 'Your quote is in your email. Reply to it with any question.' },
  accepted: { label: 'Accepted', next: 'Thanks. We will confirm your date with you.' },
  expired: { label: 'Expired', next: 'This quote has expired. Ask for a new one any time.' },
  declined: { label: 'Closed', next: 'This request is closed. Ask for a new quote any time.' }
};
/** Where a quote request stands, by the private link in its confirmation email. Works signed out. */
export function MyRequest({ token }: { token: string }) {
  const s = useLoad(() => cl.request(token), [token]);
  return (
    <Loaded s={s}>{(r) => {
      const st = STATUS[r.status] ?? STATUS.requested!;
      return (
        <Screen>
          <H1>{`Request ${r.number}`}</H1>
          <P quiet>{r.first_name ? `Thanks, ${r.first_name}. Here is where your request stands.` : 'Here is where your request stands.'}</P>
          <Card><Facts rows={[['Status', st.label], ['Service', r.service], ...(r.city ? [['City', r.city] as [string, string]] : []), ...(r.preferred_date ? [['Preferred date', longDay(r.preferred_date) || r.preferred_date] as [string, string]] : [])]} /></Card>
          <P>{r.in_service_area === false && r.status === 'requested' ? 'Your address looks to be outside the area our crews cover today. We saved your request and will contact you if we can help.' : st.next}</P>
        </Screen>
      );
    }}</Loaded>
  );
}
