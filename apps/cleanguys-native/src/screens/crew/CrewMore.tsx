import { Row } from '@almash/kit/native-app/ui';
import { useGo } from '../../nav';
import { PageList } from './parts';

/** The More tab: the pages that are not tabs. */
export function CrewMore() {
  const go = useGo();
  const rows: Array<[string, string, string]> = [['CrewOnboarding', 'Account', 'Details, documents, payout account and agreement'], ['CrewSite', 'My site', 'Your own booking site and its requests'], ['CrewGuide', 'Guide', 'How to take offers, run a job and get paid'], ['CrewSettings', 'Settings', 'Company details, alerts and payout details']];
  return <PageList items={rows.map(([s, t, d]) => <Row key={s} title={t} detail={d} onPress={() => go(s)} />)} onRefresh={() => {}} />;
}
