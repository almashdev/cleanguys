/** A phone number as people write it. Anything that is not ten digits (a covered number, a number from abroad) stays as it is. */
export const phoneText = (e164: string): string => {
  const d = e164.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : e164;
};
/** The database covered this number for the person's role (0246). */
export const covered = (v: string | null | undefined): boolean => !!v && v.includes('•••');
