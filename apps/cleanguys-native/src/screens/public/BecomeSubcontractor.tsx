import { useMemo } from 'react';
import { applyTracking } from '../../api/extras';
import type { ScreenProps } from '../../slice';
import { DocScreen } from './DocView';
import { ApplyTracking } from './forms';

// The site's /become-a-subcontractor. A link with ?from=<referral> and the tracked link's utm tags fills in the form the
// way the website does (the link's params reach the screen through links.ts matchLink).
export function BecomeSubcontractor({ params }: Partial<ScreenProps>) {
  const t = useMemo(() => applyTracking(params), [params]);
  return <ApplyTracking.Provider value={t}><DocScreen path="/become-a-subcontractor" /></ApplyTracking.Provider>;
}
