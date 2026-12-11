import { RefreshControl, ScrollView } from 'react-native';
import { Button, Card, H1, H2, P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { useGo } from '../../nav';
import { Problem, useLoad } from '../partners/hooks';
import { investor } from './data';
import { DocRows, WhatsNew } from './Parts';

/** /investor: a greeting, the latest documents and the latest updates. */
export function InvestorHome() {
  const go = useGo();
  const { data: h, err, code, loading, reload } = useLoad(() => investor.home());
  return (
    <ScrollView refreshControl={<RefreshControl refreshing={false} onRefresh={reload} />}>
      <Screen>
        <Problem err={err} code={code} retry={reload} />
        {h === null && loading ? <Skeleton lines={5} /> : null}
        {h ? (
          <>
            <H1>{`Hello ${h.me.name.split(/\s+/)[0]}`}</H1>
            <P quiet>{`Your ${h.business} documents and what each release added.`}</P>
            <Card><H2>Latest documents</H2><DocRows kinds={h.kinds} limit={4} /><Button kind="quiet" title="Every document" onPress={() => go('InvestorDocuments')} /></Card>
            <WhatsNew business={h.business} feed={h.feed} compact />
            <Button kind="quiet" title="Every update" onPress={() => go('InvestorUpdates')} />
          </>
        ) : null}
      </Screen>
    </ScrollView>
  );
}
