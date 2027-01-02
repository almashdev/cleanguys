'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { answerLine, answerStep, LOOK_EVERY, type AnswerDo } from './answering';

const BOX = '.aki-answer textarea, .lem__box textarea';
const open = () => new URLSearchParams(location.search).get('c');
async function ask(c: string, what: AnswerDo): Promise<string | null> {
  try {
    const r = await fetch('/api/staff/answering', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ c, do: what }), keepalive: what === 'drop' });
    const d = (await r.json()) as { by?: unknown };
    return typeof d.by === 'string' ? d.by : null;
  } catch { return null; }
}

/** Around an answer box (the inbox, the email of a lead): says who writes to this person now, and says it to the others
 *  while you type. Without `conv` it is the conversation open in the address. */
export function Answering({ conv, children }: { conv?: string; children: React.ReactNode }) {
  const [by, setBy] = useState<string | null>(null);
  const held = useRef<{ c: string; at: number } | null>(null);
  useEffect(() => {
    let on = true;
    const drop = () => { if (held.current) { void ask(held.current.c, 'drop'); held.current = null; } };
    let seen: string | null = null;
    const look = async () => {
      const c = conv ?? open();
      if (c !== seen) { seen = c; drop(); setBy(null); }
      if (!c || document.visibilityState !== 'visible') return;
      const name = await ask(c, 'look');
      if (on && c === (conv ?? open())) setBy(name);
    };
    void look();
    const slow = setInterval(() => void look(), LOOK_EVERY);
    // the inbox opens another conversation without a page load
    const quick = conv ? 0 : setInterval(() => { if (open() !== seen) void look(); }, 1000);
    window.addEventListener('pagehide', drop);
    return () => { on = false; clearInterval(slow); clearInterval(quick); window.removeEventListener('pagehide', drop); drop(); };
  }, [conv]);
  const typed = async (e: FormEvent) => {
    const el = e.target as HTMLElement, c = conv ?? open();
    if (!c || !(el instanceof HTMLTextAreaElement) || !el.matches(BOX)) return;
    const mine = held.current?.c === c, now = Date.now(), step = answerStep(el.value, mine, held.current?.at ?? 0, now);
    if (!step) return;
    held.current = step === 'hold' ? { c, at: now } : null;
    const name = await ask(c, step);
    if (name) held.current = null;
    if (c === (conv ?? open())) setBy(name);
  };
  return (
    <div onInput={(e) => void typed(e)} onSubmit={() => { if (held.current) held.current.at = 0; }}>
      {by ? <p role="status" data-testid="answering" className="mb-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-950">{answerLine(by)}</p> : null}
      {children}
    </div>
  );
}
