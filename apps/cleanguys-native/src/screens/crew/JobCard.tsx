import { Row } from '@almash/kit/native-app/ui';
import { money, words } from '../../api';
import { longDay, slot, type JobRow } from '../../api/crew';

/** One job in a list: number and service, the day, the place, the payout, the status. */
export function JobCard({ j, open }: { j: JobRow; open: (id: string) => void }) {
  const when = [longDay(j.date), slot(j)].filter(Boolean).join(', ');
  const detail = [when, j.city, j.payout_cents ? `payout ${money(j.payout_cents)}` : '', j.site ? 'from your site' : ''].filter(Boolean).join(' · ');
  return <Row title={`${j.job_number} · ${j.service}`} detail={detail} trailing={words(j.status)} onPress={() => open(j.id)} />;
}
