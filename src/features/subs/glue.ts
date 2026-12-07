import 'server-only';
import { createSignRequest } from '@almash/kit/esign';
import { encryptField, fieldKeysFromEnv, last4 } from '@almash/kit/security';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import type { ServerName } from '@/lib/db/types';
import { esignDb } from '@/integrations/esign';
import { payments, paymentsReady } from '@/integrations/payments';
import { domainEventFromFacts } from '@/integrations/subscriptions/core';
import { subscriptions } from '@/integrations/subscriptions';
import { domainPointsAtSite } from '@/server/domain';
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
  const ctx = await call<{ domain: string | null; slug: string }>('wl_domain_context', {});
  const site = await call<{ root: string | null }>('wl_site_get');
  if (!ctx.domain || !site.root) return { ok: false, message: COPY.site.domainWrite };
  if (!(await domainPointsAtSite(ctx.domain, `${ctx.slug}.${site.root}`))) return { ok: false, message: COPY.site.domainMissing };
  await call('wl_domain_verified', { domain: ctx.domain });
  return { ok: true, message: COPY.site.domainVerified };
}

export async function subscribeDomainWith(call: SubCall): Promise<{ ok: true; url: string } | { ok: false; message: string }> {
  if (!paymentsReady()) return { ok: false, message: COPY.site.domainCardsClosed };
  const ctx = await call<{ fleet_id: string; company: string; email: string; domain: string; customer_id: string | null; price_cents: number }>('wl_domain_context', { for: 'subscribe' });
  let customer = ctx.customer_id;
  if (!customer) {
    customer = (await payments().adapter.createCustomer({ email: ctx.email, name: ctx.company, partyId: ctx.fleet_id, idempotencyKey: `domain-customer:${ctx.fleet_id}` })).id;
    await call('wl_domain_customer_set', { fleet_id: ctx.fleet_id, customer_id: customer });
  }
  const back = `${env.siteOrigin}/subcontractor/site`;
  const subs = subscriptions();
  if (!subs) return { ok: false, message: COPY.site.domainInvoiceOnly };
  const c = await subs.checkout({ customerId: customer, domain: ctx.domain, amountCents: ctx.price_cents, fleetId: ctx.fleet_id, successUrl: `${back}?domain=paid`, cancelUrl: `${back}?domain=cancelled` });
  // the fake provider takes payment at once
  if (c.instant) await server('wl_domain_event', domainEventFromFacts(c.instant, ctx.fleet_id, false));
  return { ok: true, url: c.url };
}

export async function cancelDomainWith(call: SubCall): Promise<Outcome> {
  const ctx = await call<{ fleet_id: string; sub_id: string | null; status: string | null }>('wl_domain_context', {});
  if (!ctx.sub_id || !['active', 'past_due'].includes(ctx.status ?? '')) return { ok: false, message: COPY.site.domainNoCancel };
  const subs = subscriptions();
  if (!subs) return { ok: false, message: COPY.site.domainInvoiceCancel };
  const facts = await subs.cancel(ctx.sub_id, ctx.status === 'active');
  await server('wl_domain_event', domainEventFromFacts(facts, ctx.fleet_id, facts.status === 'canceled'));
  return { ok: true, message: COPY.site.domainCancelled };
}
