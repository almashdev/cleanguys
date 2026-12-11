// The investor portal's API (server: src/features/mobile/slices/investor.ts). Pure TypeScript on top of api.call.
import { seg } from '@almash/kit/native-app/api-core';
import type { Api, Answer } from '../api';

export interface InvestorMe { name: string; email: string; unread: number; notices: Array<{ item: string; title: string; version: number; read: boolean; date: string }> }
export interface InvestorDoc { id: string; title: string; file_kind: 'pdf' | 'link'; line: string }
export interface InvestorKind { key: string; label: string; items: InvestorDoc[] }
export interface InvestorFeedItem { id: string; title: string; date: string | null; points: string[] }
export interface InvestorHome { me: InvestorMe; business: string; kinds: InvestorKind[]; feed: InvestorFeedItem[] }
export interface InvestorUpdates { me: InvestorMe; business: string; feed: InvestorFeedItem[] }
export interface InvestorOpen { kind: 'pdf' | 'link'; url: string }

/** The file name a downloaded document gets: its title in plain characters. */
export const fileName = (title: string) => `${(title.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'document').slice(0, 80)}.pdf`;

export function investorApi(call: Api['call']) {
  const get = <T>(path: string): Promise<Answer<T>> => call<T>('investor', 'GET', path);
  return {
    begin: (email: string) => call<{ message: string }>('public', 'POST', '/investor/auth/begin', { email }),
    finish: (code: string) => call<{ token: string }>('public', 'POST', '/investor/auth/finish', { code }),
    signOut: () => call<Record<string, never>>('investor', 'POST', '/investor/sign-out', {}),
    me: () => get<InvestorMe>('/investor/me'),
    home: () => get<InvestorHome>('/investor/home'),
    documents: () => get<{ kinds: InvestorKind[] }>('/investor/documents'),
    updates: () => get<InvestorUpdates>('/investor/updates'),
    open: (id: string) => get<InvestorOpen>(`/investor/documents/${seg(id)}/open`)
  };
}
export type InvestorApi = ReturnType<typeof investorApi>;
