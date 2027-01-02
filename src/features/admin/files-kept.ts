// What the page Files kept reads (0273 app.files_kept), for the site and the app's API.
export interface FilesKept {
  on: boolean; due: number; kept: number; gone: number; last_gone_at: string | null;
  kinds: Array<{ kind: string; key: string; label: string; hint: string; months: number; files: number; due: number; held: number }>;
  would_go: Array<{ key: string; kind: string; label: string; job_id: string | null; dated_on: string; due_on: string }>;
  stays: Array<{ key: string; label: string; job_id: string | null; due_on: string; why: string }>;
  holds: Array<{ id: string; job_id: string; job_number: string; reason: string; by: string | null; at: string }>;
}
const files = (n: number) => (n === 1 ? '1 file' : `${n} files`);
/** One line under the switch: what happens now, and what would happen. */
export const dueWords = (d: Pick<FilesKept, 'on' | 'due' | 'kept' | 'gone'>): string =>
  `${d.on ? `${files(d.due)} past the keep time ${d.due === 1 ? 'goes' : 'go'} within the next hours.` : `Nothing is deleted. Turned on now, ${files(d.due)} would go.`} ${d.kept ? `${files(d.kept)} past the time ${d.kept === 1 ? 'stays' : 'stay'}, with the reason below.` : ''}${d.gone ? ` ${files(d.gone)} deleted so far.` : ''}`.trim().replace(/ {2,}/g, ' ');
