// What an invoice comes to while it is being written. The database works it out again from the same rules (app.invoice_write):
// each line is rounded to the cent, then the HST is taken once on the lines that carry it.
export interface Line { label: string; quantity: string; unit: string; taxed: boolean }
export const emptyLine = (): Line => ({ label: '', quantity: '1', unit: '', taxed: true });

/** Dollars as a person types them, to cents. Null: not an amount. A minus in front is a discount. */
export function cents(v: string): number | null {
  const s = v.trim().replace(/[$,\s]/g, '');
  return /^-?\d{1,9}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : null;
}
/** Half a cent goes away from zero, as the database rounds. */
const round = (n: number) => Math.sign(n) * Math.round(Math.abs(n) + 1e-7);
export function lineCents(l: Line): number | null {
  const q = Number(l.quantity.trim().replace(',', '.') || '1'), u = cents(l.unit);
  return u === null || !(q > 0) ? null : round(q * u);
}
export function totals(lines: readonly Line[], taxBp: number): { net: number; tax: number; total: number } {
  let net = 0, base = 0;
  for (const l of lines) { const c = lineCents(l) ?? 0; net += c; if (l.taxed) base += c; }
  const tax = round((base * taxBp) / 10_000);
  return { net, tax, total: net + tax };
}
/** The lines a form sent, in order; an empty line at the end is left out. */
export function linesOf(f: FormData): Line[] {
  const label = f.getAll('line_label').map(String), quantity = f.getAll('line_quantity').map(String), unit = f.getAll('line_unit').map(String), taxed = f.getAll('line_taxed').map(String);
  return label.map((l, i) => ({ label: l.slice(0, 300), quantity: (quantity[i] ?? '').slice(0, 20), unit: (unit[i] ?? '').slice(0, 20), taxed: taxed[i] === 'yes' })).filter((l) => l.label.trim() || l.unit.trim());
}
