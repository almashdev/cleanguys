import 'server-only';
import type { FormChoice } from '@/server/actions/staff';
import { door } from '@/lib/db';
import { staff } from '@/server/session';

/** What to offer when a crew is not available (0162 app.job_free_times): empty when it is, or when the person may not ask. */
export async function freeTimes(p: Record<string, string>): Promise<FormChoice[]> {
  const s = await staff();
  return s ? door<FormChoice[]>(s, 'staff_read', 'job_free_times', p).catch(() => []) : [];
}
