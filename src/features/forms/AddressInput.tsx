'use client';
import { useEffect, useId, useRef, useState, type InputHTMLAttributes } from 'react';
import type { AddressItem } from '@/app/api/address/route';

/** Writes into a field of the form the way typing does, so a form that keeps or checks what was typed sees it. */
function write(el: Element | RadioNodeList | null | undefined, value: string) {
  if (!(el instanceof HTMLInputElement)) return;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

/** A street address field that suggests addresses after the number and a few letters of the street. A choice fills this field, and the city and the
 *  postal code of the same form. With nothing to suggest it is a plain text field: typing by hand always works. `label` is the words of its label. */
export function AddressInput({ label, className, autoComplete = 'street-address', ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const [items, setItems] = useState<AddressItem[]>([]);
  const [at, setAt] = useState(-1);
  const [said, setSaid] = useState('');
  const input = useRef<HTMLInputElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined), turn = useRef(0);
  const list = useId();
  useEffect(() => () => clearTimeout(timer.current), []);
  const close = () => { clearTimeout(timer.current); turn.current++; setItems([]); setAt(-1); };
  function typed(q: string) {
    clearTimeout(timer.current); const n = ++turn.current; setSaid('');
    if (!/^\s*\d+\S*\s+\p{L}/u.test(q)) { setItems([]); setAt(-1); return; }
    timer.current = setTimeout(async () => {
      const r = await fetch(`/api/address?q=${encodeURIComponent(q.trim())}`).then((x) => x.json()).catch(() => null) as { items?: AddressItem[] } | null;
      if (n !== turn.current) return;
      const found = r?.items ?? [];
      setItems(found); setAt(-1); if (found.length) setSaid(`${found.length} ${found.length === 1 ? 'address' : 'addresses'} found`);
    }, 250);
  }
  function pick(i: AddressItem) {
    const f = input.current?.form;
    write(input.current, i.line);
    if (i.city) write(f?.elements.namedItem('city'), i.city);
    if (i.postal) write(f?.elements.namedItem('postal'), i.postal);
    close(); setSaid('Address filled in'); input.current?.focus();
  }
  return (
    <span className="relative block">
      <input {...rest} ref={input} type="text" name="address" aria-label={label} className={className} role="combobox" aria-autocomplete="list" aria-expanded={items.length > 0} aria-controls={list} aria-activedescendant={at >= 0 ? `${list}-${at}` : undefined}
        // the browser's own list would cover ours
        autoComplete={items.length ? 'off' : autoComplete} onChange={(e) => { if (e.nativeEvent.isTrusted) typed(e.target.value); rest.onChange?.(e); }} onBlur={close}
        onKeyDown={(e) => {
          if (!items.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((n) => (n + 1) % items.length); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((n) => (n <= 0 ? items.length : n) - 1); }
          else if (e.key === 'Enter' && at >= 0) { e.preventDefault(); pick(items[at]!); }
          else if (e.key === 'Escape') close();
        }} />
      <span className={items.length ? 'absolute inset-x-0 top-full z-30 mt-1 block overflow-hidden rounded-md border border-slate-300 bg-white text-base font-normal text-slate-900 shadow-lg' : 'hidden'} onMouseDown={(e) => e.preventDefault()}>
        <span id={list} role="listbox" aria-label="Addresses" className="block">
          {items.map((i, n) => (
            <span key={`${i.line}|${i.city}`} id={`${list}-${n}`} role="option" aria-selected={n === at} onClick={(e) => { e.preventDefault(); pick(i); }} onMouseEnter={() => setAt(n)} className={`flex min-h-11 cursor-pointer flex-wrap items-center gap-x-2 px-3 py-2 ${n === at ? 'bg-slate-100' : ''}`}>
              <span className="font-semibold">{i.line}</span><span className="text-slate-700">{[i.city, i.postal].filter(Boolean).join(', ')}</span>
            </span>
          ))}
        </span>
        <span className="block border-t border-slate-200 px-3 py-1 text-xs text-slate-700">Statistics Canada, Open Government Licence</span>
      </span>
      <span role="status" className="sr-only">{said}</span>
    </span>
  );
}
