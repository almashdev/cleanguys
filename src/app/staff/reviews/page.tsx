import Link from 'next/link';
import { BTN2, Card, Empty, PageTitle, Tile, TILE_GRID, when } from '@/features/staff/ui';
import { Listed } from '@almash/kit/list/listed';
import { door, showable } from '@/lib/db';
import { requireStaff } from '@/server/session';

// From CarmaCars Reviews: what clients rated, newest first. A low rating has already raised a quality flag for Dispatch.
interface R { average: number | null; count: number; asked: number; rows: Array<{ job_id: string; job_number: string; stars: number; note: string | null; crew: string | null; at: string }> }
export default async function Reviews({ searchParams }: { searchParams: Promise<{ low?: string }> }) {
  const me = await requireStaff('/staff/reviews');
  const low = (await searchParams).low === '1';
  let v: R | null = null, refused = '';
  try { v = await door<R>(me, 'staff_read', 'reviews', low ? { max_stars: 2 } : {}); } catch (e) { refused = showable(e); }
  if (refused || !v) return <><PageTitle title="Reviews" /><Empty>{refused}</Empty></>;
  return (
    <>
      <PageTitle title="Reviews" sub="Each client is asked once, a day after the job is done." />
      <div className={`${TILE_GRID} mb-6`}><Tile label="Average rating" value={v.average ?? 'None yet'} /><Tile label="Reviews" value={v.count} /><Tile label="Asked" value={v.asked} /></div>
      <Card title={low ? 'Low ratings (1 or 2 stars)' : 'Newest first'} action={<Link href={low ? '/staff/reviews' : '/staff/reviews?low=1'} className={BTN2}>{low ? 'Show all' : 'Show low ratings only'}</Link>}>
        {v.rows.length === 0 ? <Empty>No reviews yet.</Empty> : (
          <Listed id="reviews" order="newest" filters={['Stars', 'Crew']} by={v.rows.map((r) => ({ Job: r.job_number, Received: when(r.at), Stars: r.stars === 1 ? '1 star' : `${r.stars} stars`, Crew: r.crew }))}><ul className="today-rows" data-testid="reviews">
            {v.rows.map((r) => <li key={`${r.job_id}-${r.at}`} className="today-row"><div className="today-row__main"><Link href={`/staff/jobs/${r.job_id}`} className="today-row__open">{r.job_number}</Link><p className="font-semibold text-slate-900"><span aria-label={`${r.stars} of 5 stars`}>{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)}</span> <span className="text-sm font-normal text-slate-700">{r.crew ?? ''} · {when(r.at)}</span></p>{r.note ? <p className="break-words text-sm text-slate-800">{r.note}</p> : null}</div></li>)}
          </ul></Listed>
        )}
      </Card>
    </>
  );
}
