/** A typed postal code is a whole one or its first three characters; empty is fine. Answers words to show, or null. */
export const postalProblem = (v: unknown): string | null =>
  typeof v !== 'string' || !v.trim() || /^[a-z]\d[a-z]([ -]?\d[a-z]\d)?$/i.test(v.trim()) ? null : 'Write the postal code like L1S 1A1, or leave it empty.';
