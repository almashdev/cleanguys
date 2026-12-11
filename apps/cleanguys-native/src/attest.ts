import { Platform } from 'react-native';
import { attestBody } from '@almash/kit/attest/rn';
import type { Attest } from './api';

// The phone check before a signed-out form (server: src/server/attest.ts in the site), from the kit: iPhone registers an
// App Attest key once per install and signs each form with it; Android asks Play Integrity for each form. The proof
// covers a one-use challenge and the exact body text. The Google Cloud project number comes from the server with each
// challenge, so it changes without a new build: attestBody reads it after it has asked for the form challenge.
export const attest: Attest = async (body, ask) => {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return null;
  let project: string | null = null;
  return attestBody({
    platform: Platform.OS,
    storeKey: 'cleanguys.attest',
    challenge: async (purpose) => {
      const c = await ask.challenge(purpose);
      if (!c) throw new Error('attest: no challenge');
      project = c.project;
      return c.challenge;
    },
    register: ask.register,
    get cloudProjectNumber() { return project ?? undefined; }
  }, body);
};
