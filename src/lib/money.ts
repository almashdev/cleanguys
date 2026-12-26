/** Cents as dollars, the way CleanGuys writes money: "$1,130.00". */
export const dollars = (cents: number | null | undefined): string =>
  `${(cents ?? 0) < 0 ? '-' : ''}$${(Math.abs(cents ?? 0) / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "2026-11-20" as "Friday, November 20" (a calendar date, no time zone shift). */
export const longDay = (d: string | null | undefined): string => {
  if (!d || !/^\d{4}-\d{2}-\d{2}/.test(d)) return '';
  return new Date(`${d.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
};
