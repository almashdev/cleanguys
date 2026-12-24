import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { CREW_JOB_COLUMNS, crewStep } from './legacy-portal';

describe('what a crew may do and see on its own job', () => {
  it('takes one step at a time, with its photo', () => {
    expect(crewStep('assigned', 'en_route', [])).toBeNull();
    expect(crewStep('en_route', 'in_progress', ['before'])).toBeNull();
    expect(crewStep('in_progress', 'completed', ['before', 'after'])).toBeNull();
    expect(crewStep('en_route', 'in_progress', [])).toMatch(/before photo/);
    expect(crewStep('in_progress', 'completed', ['before'])).toMatch(/after photo/);
  });
  it('refuses every other status', () => {
    for (const from of ['requested', 'scheduled', 'assigned', 'en_route', 'in_progress', 'completed', 'invoiced', 'paid', 'cancelled'])
      for (const to of ['paid', 'invoiced', 'cancelled', 'quote_accepted', '', undefined, null, { a: 1 }]) expect(crewStep(from, to, ['before', 'after'])).not.toBeNull();
  });
  it('reads no staff notes or private codes', () => {
    expect(CREW_JOB_COLUMNS).not.toMatch(/\*|internal|token|stripe|platform/);
  });
});
