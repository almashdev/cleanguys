import { Linking, View } from 'react-native';
import { phoneText } from '../../ui/phone';
import * as ExpoLinking from 'expo-linking';
import { Badge, Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { matchLink } from '../../links';
import { useGo } from '../../nav';
import { allLinks } from '../../slices';
import { QuoteSteps } from '../quote/QuoteSteps';
import { Form, Loaded, cl, useLoad } from './parts';
import { Title } from '../../ui/title';

/** Get your free estimate: the website's /quote page. Works signed out; the link may name the service, the city, a kind of
 *  property or a prize code. */
export function ClientQuoteForm({ q = {} }: { q?: Record<string, string> }) {
  const o = useLoad(cl.quoteOptions); const go = useGo(); const url = ExpoLinking.useURL();
  const code = /^CG[A-Za-z0-9]{6}$/.test(q.code ?? '') ? q.code : /[?&]code=(CG[A-Za-z0-9]{6})(?:&|$)/.exec(url ?? '')?.[1];
  const open = (href: string) => { const m = matchLink(href, allLinks); if (m) go(m.screen, m.params); };
  return (
    <Loaded s={o}>{(opt) => (
      <Form>
        <Title>{opt.copy.title}</Title>
        <P quiet>{opt.copy.intro}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{opt.copy.trust.map((t) => <Badge key={t}>{t}</Badge>)}</View>
        <Card><QuoteSteps opt={opt} service={q.service} city={q.city} property={q.type === 'commercial' ? 'commercial' : undefined} message={code ? `Prize code ${code}` : ''} open={open} /></Card>
        <Card>
          <H2>{opt.copy.callTitle}</H2>
          <P>{opt.copy.callBody}</P>
          <Button title={phoneText(opt.phone_display)} onPress={() => Linking.openURL(`tel:${opt.phone}`)} />
          <Button kind="quiet" title="WhatsApp us" onPress={() => Linking.openURL(`https://wa.me/${opt.phone.replace(/\D/g, '')}`)} />
        </Card>
      </Form>
    )}</Loaded>
  );
}
