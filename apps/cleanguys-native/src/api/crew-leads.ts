// Crew companies that finders hand over: the same words as the site's src/features/referrals/crew-leads.ts, which
// src/features/referrals/crew-leads.test.ts compares with these.
export const CREW_LEAD_STATUS: Record<string, string> = { new: 'New', talking: 'Talking', invited: 'Application sent', applied: 'Applied', active: 'Active', closed: 'Closed' };
/** What the finder reads on their own page. */
export const FINDER_STATUS: Record<string, string> = { new: 'We got it', talking: 'We are talking with them', invited: 'They have our application', applied: 'They applied, we check their papers', active: 'Active: you earned your fee', closed: 'It did not work out' };
