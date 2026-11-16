import { describe, expect, it } from 'vitest';
import { jobIcs } from './ics';

const base = { job_number: 'CG-J-5001', service: 'Gutter Cleaning', date: '2026-12-03', start: '09:00:00', end: '11:00:00', address: '1 Test Road, Oakville', cancelled: false, updated_at: '2026-11-16T10:00:00Z', brand: 'CleanGuys' };
describe('job calendar invite', () => {
  it('has the window in Toronto time and the place', () => {
    const s = jobIcs(base, 'cleanguys.ca');
    expect(s).toContain('DTSTART;TZID=America/Toronto:20261203T090000');
    expect(s).toContain('DTEND;TZID=America/Toronto:20261203T110000');
    expect(s).toContain('LOCATION:1 Test Road\\, Oakville');
    expect(s).toContain('UID:CG-J-5001@cleanguys.ca');
    expect(s.endsWith('\r\n')).toBe(true);
  });
  it('is a whole day without a window, and cancelled when the job is', () => {
    const s = jobIcs({ ...base, start: null, end: null, cancelled: true }, 'x.example.test');
    expect(s).toContain('DTSTART;VALUE=DATE:20261203');
    expect(s).toContain('DTEND;VALUE=DATE:20261204');
    expect(s).toContain('STATUS:CANCELLED');
  });
});
