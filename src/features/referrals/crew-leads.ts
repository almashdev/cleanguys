// Crew companies that finders hand over (0252): the words of each status, for staff and for the finder, and the answer
// to each step. The database moves the status; nothing here decides.
export type CrewLeadStatus = 'new' | 'talking' | 'invited' | 'applied' | 'active' | 'closed';
export const CREW_LEAD_STATUS: Record<CrewLeadStatus, string> = { new: 'New', talking: 'Talking', invited: 'Application sent', applied: 'Applied', active: 'Active', closed: 'Closed' };
/** What the finder reads on their own page. */
export const FINDER_STATUS: Record<CrewLeadStatus, string> = { new: 'We got it', talking: 'We are talking with them', invited: 'They have our application', applied: 'They applied, we check their papers', active: 'Active: you earned your fee', closed: 'It did not work out' };
export const CREW_LEAD_DONE: Record<string, string> = { take: 'This company is yours. Call them next.', release: 'Given back. Somebody else can take it.', talked: 'Saved.', invite: 'Sent. They have the application by email with their details filled in.', join: 'Joined. The status follows the application now.', close: 'Closed.', reopen: 'Open again.' };
