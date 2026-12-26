// Words for the subcontractor screens, one place for the staff portal and the subcontractor portal.
export const STEP_LABEL: Record<string, string> = {
  details: 'Business details', services: 'Services and areas', insurance: 'Insurance proof', wsib: 'WSIB proof', payouts: 'Payout account', agreement: 'Subcontractor agreement'
};
export const STATUS_WORDS: Record<string, string> = {
  pending: 'Application waiting', applied: 'Application waiting', onboarding: 'Setting up', active: 'Active', paused: 'Paused', declined: 'Declined', suspended: 'Suspended'
};
export const ISSUE_KINDS: Array<[string, string]> = [['access', 'Cannot get in'], ['weather', 'Weather'], ['damage', 'Damage found'], ['extra_work', 'Client asks for extra work'], ['client', 'About the client'], ['safety', 'Safety'], ['other', 'Something else']];
export const FLAG_KINDS: Array<[string, string]> = [['late', 'Late'], ['no_show', 'Did not show'], ['quality', 'Work quality'], ['damage', 'Damage'], ['conduct', 'Conduct'], ['photos', 'Photos missing']];
export const docLabel = (k: string) => (k === 'wsib' ? 'WSIB proof' : 'Insurance proof');
/** A private file in the staff portal (staff only) or the subcontractor portal (its own files only). */
export const staffFile = (key: string) => `/staff/files/${key}`;
export const subFile = (key: string) => `/subcontractor/files/${key}`;
/** What the first choice does, as its page says it. */
export const FIRST_WORDS = (first: boolean, active: boolean) => (first && !active ? 'It is the first choice, but it gets no jobs until it is active again.'
  : first ? 'Each new job it can do is offered here first, at the standard payout. Dispatch can still choose another company.'
  : 'It is then offered each new job it can do, at the standard payout, before Dispatch offer it to others. A company chosen by hand stays.');
