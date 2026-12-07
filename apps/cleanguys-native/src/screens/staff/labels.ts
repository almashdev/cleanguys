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
