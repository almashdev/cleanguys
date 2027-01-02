/** "(416) 555-0144" from +14165550144, on one line: its space and hyphen do not break. Another number stays as it is. */
export const phoneText = (n: string): string => {
  const d = n.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');
  return d.length === 10 ? `(${d.slice(0, 3)})\u00a0${d.slice(3, 6)}\u2011${d.slice(6)}` : n;
};
/** The server covered this number for the person's role. */
export const covered = (n: string | null | undefined): boolean => !!n && n.includes('•••');
