import { describe, expect, it } from 'vitest';
import { stepChoices, stepSaid } from './steps';

describe('putting a job step right', () => {
  it('offers steps back, steps ahead and the time of each step that stands', () => {
    expect(stepChoices('in_progress', [{ step: 'in_progress', at: '2027-01-02T15:00:00Z', by: null, reason: null }])).toEqual([
      ['scheduled', 'Take it back to scheduled'], ['en_route', 'Take it back to on the way'], ['completed', 'Set it to done'], ['time:in_progress', 'Change only the time of started']]);
    expect(stepChoices('assigned', []).map(([k]) => k)).toEqual(['en_route', 'in_progress', 'completed']);
  });
  it('says who was told', () => {
    expect(stepSaid({ fix: 'set', status: 'completed', told: 'nobody' })).toBe('The job is done now. Nobody was told.');
    expect(stepSaid({ fix: 'time', status: 'en_route', told: 'crew' })).toBe('The time of on the way is changed. The crew was told, the client was not.');
  });
});
