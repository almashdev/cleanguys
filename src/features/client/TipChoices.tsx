import { dollars } from '@/lib/money';
import { field, labelCls } from './fields';

// The tip choices: each percent with its amount, no tip (at checkout), or an amount of the client's own.
export function TipChoices({ choices, max, none = false }: { choices: Array<{ pct: number; cents: number }>; max: number; none?: boolean }) {
  return (
    <fieldset className="w-full space-y-2">
      <legend className="mb-2 font-semibold text-foreground">Add a tip for the crew</legend>
      {none ? <label className="flex min-h-12 items-center gap-3 text-base"><input type="radio" name="tip_choice" value="0" defaultChecked className="h-5 w-5" />No tip</label> : null}
      {choices.map((c, i) => (
        <label key={c.pct} className="flex min-h-12 items-center gap-3 text-base"><input type="radio" name="tip_choice" value={String(c.pct)} defaultChecked={!none && i === 1} className="h-5 w-5" />{c.pct}% ({dollars(c.cents)})</label>))}
      <label className="flex min-h-12 items-center gap-3 text-base"><input type="radio" name="tip_choice" value="other" className="h-5 w-5" />Another amount</label>
      <label className={labelCls}>Your amount in dollars (up to {dollars(max)})<input name="tip_amount" inputMode="decimal" className={field} /></label>
    </fieldset>
  );
}
