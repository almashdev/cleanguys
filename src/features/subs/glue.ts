import 'server-only';
import { createSignRequest } from '@almash/kit/esign';
import { startPlanPurchase } from '@almash/kit/plans/run';
import { encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import type { ServerName } from '@/lib/db/types';
import { esignDb } from '@/integrations/esign';
import { payDb, payments, paymentsReady } from '@/integrations/payments';
import { ownDomainState } from '@/server/domain';
import { busy, SLOW } from '@/server/pay-link';
import { COPY } from './copy';

// The subcontractor steps that need more than one database call. The site's actions (cookie session) and the native
// app's routes (bearer session) both run these through their own `call`, so the rules live once.
export type SubCall = <T = Record<string, unknown>>(name: ServerName, p?: Record<string, unknown>) => Promise<T>;
export type Outcome = { ok: boolean; message: string };

/** Contrast of white text on the colour (WCAG): buttons and links on a partner site must stay readable. */
export function contrastOnWhite(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
  return 1.05 / (l + 0.05);
}
/** The words for a refused site colour, or null when it is fine. */
export function colourRefusal(color: string): string | null {
  if (!/^#[0-9a-f]{6}$/.test(color)) return COPY.site.badColor;
  return contrastOnWhite(color) < 4.5 ? COPY.site.lightColor : null;
}

/** The bank form as the database takes it: the number is encrypted here, only the last four digits stay readable. */
export async function bankParams(v: { holder: string; institution_no: string; transit_no: string; account_no: string }): Promise<{ ok: true; p: Record<string, unknown> } | { ok: false; message: string }> {
  const digits = v.account_no.replace(/\D/g, '');
  let enc = '';
  if (digits.length >= 7 && digits.length <= 12) {
    try { enc = await encryptField(digits, fieldKeysFromEnv(process.env)); } catch { return { ok: false, message: 'Bank details cannot be saved right now. Try again in a moment.' }; }
  }
  return { ok: true, p: { account_holder: v.holder, institution_no: v.institution_no, transit_no: v.transit_no, account_no: enc, account_last4: enc ? last4(digits) : '' } };
}

/** Start the agreement: the sign request is made and kept; the person signs at its token. */
export async function startAgreement(call: SubCall): Promise<{ token: string }> {
  const b = await call<{ fleet_id: string; signer_name: string; signer_email: string; fields: Record<string, string | number> }>('sub_agreement_begin');
  const r = await createSignRequest(esignDb, { kind: 'subcontractor_agreement', subject: `sub:${b.fleet_id}`, partyId: b.fleet_id, signerName: b.signer_name, signerEmail: b.signer_email,
    fields: b.fields, expiresIn: '7 days', footer: 'CleanGuys subcontractor agreement' });
  await call('sub_agreement_link', { sign_request_id: r.id });
  return { token: r.token };
}

export async function checkDomainWith(call: SubCall): Promise<Outcome> {
  const c = await call<{ domain: string | null; token: string; target: string | null; pro: boolean }>('wl_domain_context');
  if (!c.domain || !c.target) return { ok: false, message: COPY.site.domainWrite };
  const state = await ownDomainState(c.domain, c.target, c.token);
  if (state !== 'ok') return { ok: false, message: state === 'txt' ? COPY.site.domainNoTxt : COPY.site.domainNoPoint(c.target) };
  await call('wl_domain_verified', { domain: c.domain, token: c.token });
  return { ok: true, message: c.pro ? COPY.site.domainOpen : COPY.site.domainVerified };
}

/** Start Pro, or pay an overdue month with another card: the pay page to go to. With cards off nothing starts and nothing is charged. */
export async function buyPlanWith(call: SubCall): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!paymentsReady()) return { ok: false, message: COPY.plan.cardsOff };
  if (await busy('plan-buy', 20)) return { ok: false, message: SLOW };
  const b = await call<{ subject: string; party: { id: string; email: string; name: string } }>('wl_plan_begin');
  const r = await startPlanPurchase(payments().adapter, payDb, { subject: b.subject, plan: 'pro', party: b.party, brand: 'CleanGuys' });
  return { ok: true, url: r.paid ? '/subcontractor/site' : `/pay/${r.token}` };
}
export async function changePlanWith(call: SubCall, what: 'cancel' | 'resume'): Promise<Outcome> {
  // the monthly own domain of before Pro is stopped by the team: no card is behind it here
  if (what === 'cancel' && (await call<{ old_plan: boolean }>('wl_domain_context')).old_plan) return { ok: false, message: COPY.plan.oldStop };
  const r = await call<{ status?: string }>('wl_plan_change', { do: what });
  return { ok: true, message: what === 'resume' ? COPY.plan.resumed : r.status === 'ended' ? COPY.plan.stoppedNow : COPY.plan.stopped };
}
