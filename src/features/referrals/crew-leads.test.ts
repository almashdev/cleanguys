import { describe, expect, it } from 'vitest';
import * as app from '../../../apps/cleanguys-native/src/api/crew-leads';
import { CREW_LEAD_STATUS, FINDER_STATUS } from './crew-leads';

describe('crew companies of finders', () => {
  it('the site and the app say the same words', () => {
    expect(app.CREW_LEAD_STATUS).toEqual(CREW_LEAD_STATUS);
    expect(app.FINDER_STATUS).toEqual(FINDER_STATUS);
  });
});
