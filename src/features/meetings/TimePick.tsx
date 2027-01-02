'use client';
import { useState } from 'react';
import type { CallDay } from './model';

/** Choose a day, then one of its times. Sends `at`. */
export function TimePick({ days, now }: { days: CallDay[]; now?: string }) {
  const [day, setDay] = useState(days[0]?.day ?? '');
  const d = days.find((x) => x.day === day) ?? days[0];
  if (!d) return <p className="text-base">No time is available in the next days. Call us or write to us and we find one.</p>;
  return (
    <div className="w-full space-y-3">
      <label className="block text-sm font-semibold">Day<select value={d.day} onChange={(e) => setDay(e.target.value)} className="mt-1 block min-h-12 w-full max-w-sm rounded-md border border-slate-400 bg-white px-3 text-base">{days.map((x) => <option key={x.day} value={x.day}>{x.label}</option>)}</select></label>
      <fieldset><legend className="text-sm font-semibold">Time (Toronto)</legend>
        <div className="mt-1 flex flex-wrap gap-2" key={d.day} data-testid="call-times">{d.times.map((t) => (
          <label key={t.at} className="relative inline-flex min-h-11 cursor-pointer items-center rounded-md border border-slate-400 bg-white px-3 text-base text-slate-900 has-[:checked]:border-primary has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2">
            <input type="radio" name="at" value={t.at} required defaultChecked={t.at === now} className="absolute inset-0 cursor-pointer opacity-0" />{t.label}</label>))}</div>
      </fieldset>
    </div>
  );
}
