// The site's words for subcontractor screens (src/features/subs/labels.ts): one place for the staff screens of the app.
export const STEP_LABEL: Record<string, string> = {
  details: 'Business details', services: 'Services and areas', insurance: 'Insurance proof', wsib: 'WSIB proof', payouts: 'Payout account', agreement: 'Subcontractor agreement'
};
export const STATUS_WORDS: Record<string, string> = {
  pending: 'Application waiting', applied: 'Application waiting', onboarding: 'Setting up', active: 'Active', paused: 'Paused', declined: 'Declined', suspended: 'Suspended'
};
export const FLAG_KINDS = [['late', 'Late'], ['no_show', 'Did not show'], ['quality', 'Work quality'], ['damage', 'Damage'], ['conduct', 'Conduct'], ['photos', 'Photos missing']] as const;
export const SEVERITY = [['minor', 'Minor'], ['major', 'Major']] as const;
export const docLabel = (k: string) => (k === 'wsib' ? 'WSIB proof' : 'Insurance proof');
export const FIRST_WORDS = (first: boolean, active: boolean) => (first && !active ? 'It is the first choice, but it gets no jobs until it is active again.'
  : first ? 'Each new job it can do is offered here first, at the standard payout. Dispatch can still choose another company.'
  : 'It is then offered each new job it can do, at the standard payout, before Dispatch offer it to others. A company chosen by hand stays.');
