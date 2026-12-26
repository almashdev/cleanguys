import type { SignWords } from '@almash/kit/sign-docs';

/** The words of CleanGuys for the kit's documents to sign. */
export const SIGN_WORDS: SignWords = { brand: 'CleanGuys', find: 'a client, a subcontractor or a referral partner', party: { client: 'Client', crew: 'Subcontractor', partner: 'Referral partner' }, timeZone: 'America/Toronto', base: '/staff/documents', api: '/api/staff/sign-doc' };
