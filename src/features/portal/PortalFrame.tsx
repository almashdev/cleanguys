'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Banknote, Briefcase, Calendar, CreditCard, File, FileText, History, House, ListTodo, Menu, Plus, User, Users, X, type LucideIcon } from 'lucide-react';
import { MotionPauseToggle } from '@almash/kit/motion';
import { KeepPlace } from '@almash/kit/ui/keep-place';
import { Logo } from '@/components/logo';
import { activeHref } from './paths';

// The one frame of every portal: the menu in groups at the side on a wide screen; on a phone a slim top bar, the most used
// pages at the foot and the whole menu behind Menu. It holds no page rules: the caller passes the entries a person may use.
export interface FrameItem { href: string; label: string; count?: number }
export interface FrameGroup { title: string; items: readonly FrameItem[] }
interface Props {
  /** what this portal is, under the logo: "Staff portal" */
  portal: string;
  home: string;
  /** who is signed in */
  who: string;
  groups: readonly FrameGroup[];
  /** up to four addresses of the menu for the bar at the foot of a phone */
  tabs: readonly string[];
  /** help buttons, beside the name */
  tools?: ReactNode;
  signOut: ReactNode;
  notice?: ReactNode;
  /** a portal for a person at home reads better in a narrow column */
  width?: 'wide' | 'narrow';
  children: ReactNode;
}
// the bar's icons by the last part of the address; the portal's own home is a house
const ICONS: Record<string, LucideIcon> = { todos: ListTodo, leads: Users, jobs: Briefcase, quotes: FileText, schedule: Calendar, calendar: Calendar, payments: CreditCard, payouts: Banknote, earnings: Banknote, account: User, request: Plus, history: History, documents: File };
function FootIcon({ href, home }: { href: string; home: string }) {
  const Icon = href === home ? House : ICONS[href.split('/').pop() ?? ''] ?? File;
  return <Icon className="h-5 w-5" aria-hidden="true" />;
}

const Count = ({ n }: { n?: number }) => (n ? <span className="ml-auto rounded-full bg-red-700 px-1.5 text-xs font-semibold leading-5 text-white">{n > 99 ? '99+' : n}<span className="sr-only"> new</span></span> : null);

function Groups({ groups, active, onGo }: { groups: Props['groups']; active: string | null; onGo?: () => void }) {
  return groups.map((g) => (
    <div key={g.title} className="mt-5 first:mt-0">
      {groups.length > 1 ? <p className="px-3 pb-1 text-xs font-semibold text-slate-600">{g.title}</p> : null}
      <ul>{g.items.map((i) => (
        <li key={i.href}>
          <Link href={i.href} onClick={onGo} aria-current={i.href === active ? 'page' : undefined}
            className={`flex min-h-11 items-center gap-2 rounded-md px-3 text-sm lg:min-h-9 ${i.href === active ? 'bg-teal-50 font-bold text-teal-900' : 'font-medium text-slate-800 hover:bg-slate-100'}`}>{i.label}<Count n={i.count} /></Link>
        </li>))}</ul>
    </div>));
}

// the site's footer is not on portal pages: its links a signed-in person still needs are under the menu
const LINK = 'inline-flex min-h-11 items-center underline hover:text-teal-900 lg:min-h-9';
const SmallLinks = () => (
  <p className="flex flex-wrap gap-x-4 text-xs text-slate-700">
    <Link href="/contact" className={LINK}>Contact us</Link><Link href="/privacy" className={LINK}>Privacy</Link><Link href="/terms" className={LINK}>Terms</Link>
    <MotionPauseToggle className={LINK} />
  </p>);

export function PortalFrame({ portal, home, who, groups, tabs, tools, signOut, notice, width = 'wide', children }: Props) {
  const path = usePathname();
  const items = groups.flatMap((g) => g.items);
  const active = activeHref(path, items.map((i) => i.href));
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path; // going to another page closes the menu
  const panel = useRef<HTMLDialogElement>(null);
  const side = useRef<HTMLElement>(null);
  useEffect(() => {
    const d = panel.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
    if (!open) return;
    // turned or widened to where the menu is at the side: the hidden dialog must not keep the page still
    const wide = matchMedia('(min-width: 64rem)'); const shut = () => { if (wide.matches) setOpenOn(null); };
    wide.addEventListener('change', shut);
    return () => wide.removeEventListener('change', shut);
  }, [open]);
  // the menu at the side is long: keep the page's own entry in sight
  useEffect(() => {
    const nav = side.current; const on = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (nav && on && (on.offsetTop < nav.scrollTop || on.offsetTop + on.offsetHeight > nav.scrollTop + nav.clientHeight)) nav.scrollTop = on.offsetTop - nav.clientHeight / 2;
  }, [active]);
  const foot = tabs.flatMap((h) => items.filter((i) => i.href === h));
  const inFoot = foot.some((i) => i.href === active);
  const waiting = items.filter((i) => !foot.includes(i)).reduce((n, i) => n + (i.count ?? 0), 0);
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <a href="#page" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Skip the menu</a>
      <div className="hidden border-r border-slate-200 bg-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col">
        <Link href={home} className="block px-6 pt-5" aria-label={`CleanGuys ${portal}, home`}><Logo className="h-9 w-auto" /></Link>
        <p className="px-6 pb-3 pt-1 text-xs text-slate-600">{portal}</p>
        <nav ref={side} aria-label={portal} className="relative flex-1 overflow-y-auto overscroll-contain px-3 pb-6"><Groups groups={groups} active={active} /></nav>
        <div className="border-t border-slate-200 px-6 py-2"><SmallLinks /></div>
      </div>
      <div className="min-w-0">
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top,0px)]">
          <div className="portal-side flex min-h-14 items-center gap-2 lg:min-h-16">
            <Link href={home} className="flex min-h-11 items-center lg:hidden" aria-label={`CleanGuys ${portal}, home`}><Logo className="h-8 w-auto" /></Link>
            <p className="ml-auto hidden min-w-0 truncate text-sm text-slate-700 sm:block lg:ml-0 lg:mr-auto">{who}</p>
            <div className="portal-tools ml-auto flex shrink-0 items-center gap-2 sm:ml-0">{tools}<div className="hidden lg:block">{signOut}</div></div>
          </div>
          {notice}
        </header>
        {/* .pmain: the part RouteProgress swaps for the next page's skeleton, so the menu stays put */}
        <div id="page" tabIndex={-1} className={`pmain staff-frame portal-side mx-auto pb-28 pt-6 lg:pb-12 ${width === 'narrow' ? 'max-w-4xl' : 'max-w-7xl'}`}>{children}</div>
        {/* a form that was refused keeps what was typed, and a save leaves the page where it was */}
        <KeepPlace />
      </div>
      <nav aria-label="Main pages" className="portal-foot fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white lg:hidden">
        <ul className="mx-auto flex max-w-xl">
          {foot.map((i) => (
            <li key={i.href} className="min-w-0 flex-1">
              <Link href={i.href} aria-current={i.href === active ? 'page' : undefined} className={`relative flex min-h-14 flex-col items-center justify-center border-t-[3px] px-1 text-center text-xs leading-tight ${i.href === active ? 'border-teal-700 font-bold text-teal-900' : 'border-transparent font-semibold text-slate-700'}`}>
                <FootIcon href={i.href} home={home} />{i.label}{i.count ? <span className="absolute right-1 top-1 rounded-full bg-red-700 px-1.5 text-[0.6875rem] leading-4 text-white">{i.count > 99 ? '99+' : i.count}<span className="sr-only"> new</span></span> : null}</Link>
            </li>))}
          <li className="min-w-0 flex-1">
            <button type="button" onClick={() => setOpenOn(path)} aria-haspopup="dialog" className={`relative flex min-h-14 w-full flex-col items-center justify-center border-t-[3px] px-1 text-xs leading-tight ${inFoot ? 'border-transparent font-semibold text-slate-700' : 'border-teal-700 font-bold text-teal-900'}`}>
              <Menu className="h-5 w-5" aria-hidden="true" />Menu{waiting ? <span className="absolute right-1 top-1 rounded-full bg-red-700 px-1.5 text-[0.6875rem] leading-4 text-white">{waiting > 99 ? '99+' : waiting}<span className="sr-only"> new</span></span> : null}</button>
          </li>
        </ul>
      </nav>
      {/* data-bug-report-ui: the Report a bug tab over pop-ups stays off the menu, its button is one tap away */}
      <dialog ref={panel} data-bug-report-ui aria-label="Menu" onClose={() => setOpenOn(null)} className="portal-menu m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain bg-white p-0 text-slate-900 lg:hidden">
        <div className="portal-side sticky top-0 flex min-h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white pt-[env(safe-area-inset-top,0px)]">
          <p className="min-w-0 truncate text-sm text-slate-700">{who}</p>
          <button type="button" onClick={() => setOpenOn(null)} aria-label="Close the menu" className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center"><X className="h-6 w-6" aria-hidden="true" /></button>
        </div>
        <nav aria-label="All pages" className="portal-side py-4 sm:columns-2 [&>div]:break-inside-avoid"><Groups groups={groups} active={active} onGo={() => setOpenOn(null)} /></nav>
        <div className="portal-side border-t border-slate-200 pb-[max(2rem,env(safe-area-inset-bottom,0px))] pt-4">{signOut}<div className="mt-3"><SmallLinks /></div></div>
      </dialog>
    </div>
  );
}
