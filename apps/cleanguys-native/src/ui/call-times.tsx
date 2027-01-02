import { useState } from 'react';
import { P } from '@almash/kit/native-app/ui';
import type { CallDay } from '../api/client';
import { PickField } from './fields';

/** Choose a day, then one of its times, for a booked call. */
export function CallTimes({ days, value, onChange }: { days: CallDay[]; value: string; onChange: (at: string) => void }) {
  const [day, setDay] = useState(days.find((d) => d.times.some((t) => t.at === value))?.day ?? days[0]?.day ?? '');
  const d = days.find((x) => x.day === day) ?? days[0];
  if (!d) return <P>No time is available in the next days. Call us or write to us and we find one.</P>;
  return (
    <>
      <PickField label="Day" value={d.day} options={days.map((x) => [x.day, x.label] as const)} onChange={(v) => { setDay(v); onChange(''); }} />
      <PickField label="Time (Toronto)" value={d.times.some((t) => t.at === value) ? value : ''} options={[['', 'Choose a time'] as const, ...d.times.map((t) => [t.at, t.label] as const)]} onChange={onChange} />
    </>
  );
}
