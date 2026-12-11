import { Field } from '@almash/kit/native-app/ui';
import { money } from '../../api';
import { Choice } from './parts';

export interface TipPick { tip_choice: string; tip_amount: string }
/** The tip choices of the website: each percent with its amount, no tip (at checkout), or an amount of the client's own. */
export function TipChoices({ choices, max, none = false, value, onChange }: { choices: Array<{ pct: number; cents: number }>; max: number; none?: boolean; value: TipPick; onChange: (v: TipPick) => void }) {
  return (
    <>
      <Choice label="Add a tip for the crew" value={value.tip_choice}
        options={[...(none ? [{ value: '0', label: 'No tip' }] : []), ...choices.map((c) => ({ value: String(c.pct), label: `${c.pct}% (${money(c.cents)})` })), { value: 'other', label: 'Another amount' }]}
        onChange={(v) => onChange({ ...value, tip_choice: v })} />
      <Field label={`Your amount in dollars (up to ${money(max)})`} value={value.tip_amount} onChangeText={(t) => onChange({ ...value, tip_amount: t })} inputMode="decimal" keyboardType="decimal-pad" />
    </>
  );
}
