import { P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { Problem, useLoad } from '../partners/hooks';
import { investor } from './data';
import { DocRows } from './Parts';
import { Title } from '../../ui/title';

/** /investor/documents: the library at its latest versions. A PDF opens in the phone's own viewer through a private link that works for 5 minutes. */
export function InvestorDocuments() {
  const { data, err, code, loading, reload } = useLoad(() => investor.documents());
  return (
    <Screen onRefresh={reload}>
      <Title>Documents</Title>
      <P quiet>The business plan, the financial forecast, the pitch deck and the feature decks, at their latest version. A PDF opens through a private link that works for 5 minutes.</P>
      <Problem err={err} code={code} retry={reload} />
      {data === null && loading ? <Skeleton lines={4} /> : null}
      {data ? <DocRows kinds={data.kinds} /> : null}
    </Screen>
  );
}
