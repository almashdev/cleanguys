// The steps of a job as Dispatch put them right, and booking over a clash with its reason: the site's src/features/staff/steps.ts and BookAnyway.
export interface Step { step: string; at: string; by: string | null; reason: string | null }
export const STEP_WORDS: Record<string, string> = { scheduled: 'Scheduled', assigned: 'Scheduled', en_route: 'On the way', in_progress: 'Started', completed: 'Done' };
const ORDER = ['scheduled', 'en_route', 'in_progress', 'completed'];
export function stepChoices(status: string, steps: readonly Step[]): Array<[string, string]> {
  const at = ORDER.indexOf(status === 'assigned' ? 'scheduled' : status);
  return [
    ...ORDER.flatMap((s, i): Array<[string, string]> => (i === at ? [] : [[s, `${i < at ? 'Take it back to' : 'Set it to'} ${STEP_WORDS[s]!.toLowerCase()}`]])),
    ...steps.map((s): [string, string] => [`time:${s.step}`, `Change only the time of ${(STEP_WORDS[s.step] ?? s.step).toLowerCase()}`])
  ];
}
export const BOOK_ANYWAY: Array<{ k: string; label: string; type?: 'switch'; max?: number }> = [{ k: 'force', label: 'Book anyway', type: 'switch' }, { k: 'force_reason', label: 'Why (only when you book anyway)', max: 300 }];
