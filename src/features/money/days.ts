/** A calendar day some days on, as "2027-02-01" (no clock, no time zone shift). */
export const addDays = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** "2027-01-01" as "January 2027". */
export const monthName = (day: string): string => new Date(`${day.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' });
