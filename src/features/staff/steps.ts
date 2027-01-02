// The steps of a job as Dispatch put them right (0272), shared by the site page and the app's answers.
export interface Step { step: string; at: string; by: string | null; reason: string | null }
export const STEP_WORDS: Record<string, string> = { scheduled: 'Scheduled', assigned: 'Scheduled', en_route: 'On the way', in_progress: 'Started', completed: 'Done' };
const ORDER = ['scheduled', 'en_route', 'in_progress', 'completed'];
/** The choices for a job at this step: every other step, then the time of each step that stands. */
export function stepChoices(status: string, steps: readonly Step[]): Array<[string, string]> {
  const at = ORDER.indexOf(status === 'assigned' ? 'scheduled' : status);
  return [
    ...ORDER.flatMap((s, i): Array<[string, string]> => (i === at ? [] : [[s, `${i < at ? 'Take it back to' : 'Set it to'} ${STEP_WORDS[s]!.toLowerCase()}`]])),
    ...steps.map((s): [string, string] => [`time:${s.step}`, `Change only the time of ${STEP_WORDS[s.step]!.toLowerCase()}`])
  ];
}
/** The answer after a step was put right: what happened and who was told. */
export function stepSaid(r: unknown): string {
  const x = r as { fix?: string; status?: string; told?: string };
  const what = x.fix === 'time' ? `The time of ${(STEP_WORDS[x.status ?? ''] ?? 'the step').toLowerCase()} is changed.` : `The job is ${(STEP_WORDS[x.status ?? ''] ?? 'changed').toLowerCase()} now.`;
  return `${what} ${x.told === 'both' ? 'The client and the crew were told.' : x.told === 'crew' ? 'The crew was told, the client was not.' : 'Nobody was told.'}`;
}
