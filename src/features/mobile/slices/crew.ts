import { choicesFromBody, CREW_NOTICE_COPY } from '@/features/notices/choices';
import { server, Refusal } from '@/lib/db';
import { documents } from '@/integrations/esign';
import { GONE, wentOnTime } from '@/server/files-kept';
import { paperPdf, type Paper } from '@/server/paper-pdf';
import { COPY } from '@/features/subs/copy';
import { AGAIN } from '@/features/agreements/model';
import { STEP_LABEL } from '@/features/subs/labels';
import { bankParams, buyPlanWith, changePlanWith, checkDomainWith, colourRefusal, startAgreement, type SubCall } from '@/features/subs/glue';
import { planForApp, type SitePlan } from '@/features/subs/plan';
import { paymentsReady } from '@/integrations/payments';
import { env } from '@/lib/env';
import { dollars } from '@/lib/money';
import { learn } from '@/features/learn/server';
import { deleteCompany, storeFile, type SubHome } from '@/server/sub';
import { uploadKey } from '@almash/kit/uploads/server';
import { once, ownerOf, receive, uploadCompany, uploadedKeys } from '@/server/uploads';
import { done, fail, received, type MobileCtx, type MobileModule } from '../respond';
import type { MobileRoute } from '../contract';
import { forApps } from '../guide-blocks';
import { readBank, readDocument, readDomain, readFileKey, readHours, readIssue, readLive, readNote, readPhoto, readProfile, readQuote, readReply, readSentDocument, readSite, readTicked, readTimeOff } from './crew-read';

// The crew slice of the native app API: every /subcontractor page and action the website has, answered for a signed-in
// company by its bearer session. Each route runs the same public.server function the site's page or action runs (names in
// src/server/actions/sub.ts and the pages), so the database checks the company and every rule. Words come from
// src/features/subs/copy.ts, the module the site's pages read too.
const r = (method: 'GET' | 'POST', path: string, perMinute: number, what: string): MobileRoute => ({ method, path, auth: 'crew', perMinute, what });
export const routes: readonly MobileRoute[] = [
  r('GET', '/crew/dashboard', 120, 'Home: the company, steps, offers, today, upcoming, notices, data checks and the words'),
  r('GET', '/crew/account', 120, 'Account: details, steps, documents, payout bank and the words'),
  r('POST', '/crew/profile', 30, 'Save the business details, services and areas'),
  r('POST', '/crew/documents', 20, 'Upload an insurance or WSIB proof'),
  { ...r('POST', '/crew/documents/file', 30, 'The file of an insurance or WSIB proof, before its Save'), form: true },
  r('POST', '/crew/bank', 20, 'Save the payout bank account'),
  r('POST', '/crew/agreement', 20, 'Start the subcontractor agreement; answers the signing token'),
  r('POST', '/crew/notices/read', 30, 'Mark all notices read'),
  r('GET', '/crew/notice-choices', 60, 'What we send you: each kind by email, text and phone alert'),
  r('POST', '/crew/notice-choices', 20, 'Save what we send you'),
  r('POST', '/crew/delete', 3, 'Delete the company account'),
  r('GET', '/crew/jobs-page', 120, 'Jobs: open and done with the words'),
  r('GET', '/crew/job-page/:id', 120, 'One job or offer with the words'),
  r('POST', '/crew/jobs/:id/checklist', 60, 'Save the ticked checklist lines'),
  r('POST', '/crew/jobs/:id/note', 30, 'Send a note to Dispatch'),
  r('POST', '/crew/jobs/:id/photo', 30, 'Add a before or after photo'),
  { ...r('POST', '/crew/jobs/:id/photos', 120, 'One of several before or after photos, sent in the background'), form: true },
  r('POST', '/crew/jobs/:id/issue', 30, 'Tell Dispatch about a problem'),
  r('POST', '/crew/offers/:id/reply', 30, 'Accept an offer, or decline it with a reason'),
  r('GET', '/crew/earnings', 120, 'Earnings with the words'),
  r('GET', '/crew/statements', 60, 'The company\'s approved monthly statements with the words'),
  r('GET', '/crew/statements/:id', 30, 'One monthly statement as a PDF'),
  r('GET', '/crew/calendar', 120, 'Calendar: hours, time off, next two weeks, with the words'),
  r('POST', '/crew/hours', 30, 'Save the working hours and teams'),
  r('POST', '/crew/time-off', 30, 'Add or remove time off'),
  r('GET', '/crew/guide', 60, 'The subcontractor guide'),
  r('GET', '/crew/file', 120, 'One of the company\'s own private photos or documents'),
  r('GET', '/crew/site', 120, 'My site: brand, prices, domain, requests, with the words'),
  r('POST', '/crew/site', 20, 'Save the site (brand, colour, logo, prices)'),
  r('POST', '/crew/site/publish', 30, 'Put the site live or take it offline'),
  r('POST', '/crew/site/domain', 30, 'Write the own domain'),
  r('POST', '/crew/site/domain/check', 20, 'Check the domain record'),
  r('POST', '/crew/site/plan', 10, 'Free and Pro: choose or pay answers the payment page, cancel and resume change the plan'),
  // the apps installed before Pro (0131) call these two
  r('POST', '/crew/site/domain/subscribe', 10, 'Start Pro; answers the payment page'),
  r('POST', '/crew/site/domain/cancel', 10, 'Stop Pro at the end of the paid month'),
  r('GET', '/crew/site/leads/:id', 120, 'One request from the company\'s site, with the words'),
  r('POST', '/crew/site/leads/:id/quote', 20, 'Send the quote for a request')
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const MAX_FILE = 3_200_000;
/** A newer agreement to sign (0262), in the words of the website. */
const againWords = (h: SubHome) => (h.sign_again ? { againTitle: AGAIN.home, again: AGAIN.homeText(h.sign_again), againStays: AGAIN.homeStays, againButton: AGAIN.button } : {});
const field = (b: unknown, k: string): unknown => (b as Record<string, unknown> | null)?.[k];

/** Start Pro, or pay an overdue month: the pay page, opened in the phone's browser (its link is the key, no sign-in). */
async function planPage(call: SubCall): Promise<Response> {
  const o = await buyPlanWith(call);
  return o.ok ? done({ url: `${env.siteOrigin}${o.url}` }) : fail(o.message, 'refused', 422);
}

async function handle(ctx: MobileCtx): Promise<Response> {
  const session = ctx.session!;
  const call: SubCall = ctx.call ?? ((name, p = {}) => server(name, { ...p, session }) as never);
  const { id } = ctx.params;
  const bad = (m: string) => fail(m, 'bad_request', 400);
  const notFound = () => fail('That was not found.', 'not_found', 404);
  const ok = (message: string) => done({ message });
  // a refusal inside a helper comes back to the route handler, which answers it in plain words

  switch (`${ctx.route.method} ${ctx.route.path}`) {
    case 'GET /crew/dashboard': {
      const [h, checks] = await Promise.all([call<SubHome>('sub_home'), call<{ issues: Array<{ key: string; severity: string; message: string; fix: string }> }>('sub_data_checks').catch((e) => { if (e instanceof Refusal) return { issues: [] }; throw e; })]);
      const left = Object.entries(h.steps).filter(([, v]) => !v).map(([k]) => STEP_LABEL[k] ?? k);
      const first = (h.company.contact_name ?? '').split(' ')[0] ?? '';
      const c = COPY.home;
      return done({ ...h, checks: checks.issues,
        copy: { title: c.greeting(first, h.company.name), sub: h.company.status === 'active' ? c.sub : null, finishTitle: c.finishTitle, finish: c.finish(left), finishButton: c.finishButton, applicationTitle: c.applicationTitle,
          application: c.application, pausedTitle: c.pausedTitle, paused: c.paused(h.company.paused_reason), offersTitle: c.offersTitle(h.offers.length), offersEmpty: c.offersEmpty, todayTitle: c.todayTitle,
          todayEmpty: c.todayEmpty, upcomingTitle: c.upcomingTitle, upcomingEmpty: c.upcomingEmpty, noticesTitle: c.noticesTitle, noticesEmpty: c.noticesEmpty, markRead: c.markRead, ...againWords(h) } });
    }
    case 'GET /crew/account': {
      const [h, bank] = await Promise.all([call<SubHome>('sub_home'), call<{ holder: string; last4: string; verified: boolean } | null>('sub_bank')]);
      const c = COPY.account;
      return done({ ...h, bank, step_labels: STEP_LABEL, approved: !['applied', 'pending'].includes(h.company.status),
        copy: { title: c.title, sub: c.sub, detailsTitle: c.detailsTitle, docsTitle: c.docsTitle, docsText: c.docsText, docsEmpty: c.docsEmpty, docsClosed: c.docsClosed, bankTitle: c.bankTitle, bank: c.bank(bank),
          bankClosed: c.bankClosed, bankNote: c.bankNote, agreementTitle: c.agreementTitle, agreementSigned: c.agreementSigned, agreementText: c.agreementText, agreementButton: c.agreementButton, ...againWords(h),
          payTitle: c.payTitle, paySoFar: h.pay_terms && h.pay_terms.done !== null ? c.paySoFar(h.pay_terms.done, h.pay_terms.days) : null } });
    }
    case 'POST /crew/profile': { await call('sub_profile_save', readProfile(ctx.body)); return ok(COPY.account.saved); }
    case 'POST /crew/documents/file': {
      const company = await uploadCompany({ session });
      return received(await receive({ headers: ctx.req.headers, owner: ownerOf.crew(company), place: 'crew-document', file: field(ctx.body, 'file'), rule: 'document', prefix: `sub-docs/${company}`, about: company, perHour: 30 }));
    }
    case 'POST /crew/documents': {
      const sent = readSentDocument(ctx.body);
      if (sent) {
        const company = await uploadCompany({ session }); const owner = ownerOf.crew(company);
        await once(uploadKey(ctx.req.headers), owner, 'crew-document-save', async () => {
          const [file_key] = await uploadedKeys(owner, 'crew-document', company, [sent.upload], 1);
          await call('sub_document_add', { kind: sent.kind, expires_on: sent.expires_on, file_key }); return { ok: true };
        });
        return ok(COPY.account.docsDone);
      }
      const d = readDocument(ctx.body); if ('error' in d) return bad(d.error);
      const home = await call<{ company: { id: string } }>('sub_home');
      const saved = await storeFile(new File([d.bytes as BlobPart], 'proof'), `sub-docs/${home.company.id}`, 'document');
      if (!saved.ok) return fail(saved.message, 'refused', 422);
      await call('sub_document_add', { kind: d.kind, expires_on: d.expires_on, file_key: saved.key });
      return ok(COPY.account.docsDone);
    }
    case 'POST /crew/bank': {
      const b = await bankParams(readBank(ctx.body));
      if (!b.ok) return fail(b.message, 'refused', 503);
      await call('sub_bank_save', b.p);
      return ok(COPY.account.bankDone);
    }
    case 'POST /crew/agreement': return done(await startAgreement(call));
    case 'POST /crew/delete': {
      await deleteCompany(session, String((ctx.body as { confirm?: unknown } | null)?.confirm ?? '').slice(0, 20));
      return ok('Your company account is deleted.');
    }
    case 'POST /crew/notices/read': { await call('sub_notices_read', {}); return ok('All read.'); }
    case 'GET /crew/notice-choices': return done({ choices: await call('crew_notices'), copy: CREW_NOTICE_COPY });
    case 'POST /crew/notice-choices': return done({ choices: (await call<{ choices: unknown }>('crew_notices_save', { choices: choicesFromBody(ctx.body) })).choices, copy: CREW_NOTICE_COPY });

    case 'GET /crew/jobs-page': {
      const d = await call<{ open: unknown[]; done: unknown[] }>('sub_jobs'); const c = COPY.jobs;
      return done({ ...d, copy: { title: c.title, sub: c.sub, scheduleTitle: c.scheduleTitle(d.open.length), scheduleEmpty: c.scheduleEmpty, doneTitle: c.doneTitle, doneEmpty: c.doneEmpty } });
    }
    case 'GET /crew/job-page/:id': {
      if (!id || !UUID.test(id)) return notFound();
      const j = await call<{ mine: boolean; site: boolean; job_number: string; area?: string | null; city: string | null; mode?: string; clocked_in?: string | null; minutes?: number } | null>('sub_job', { id });
      if (!j) return notFound();
      const c = COPY.job;
      return done({ job: j, copy: { offerTitle: c.offerTitle, sub: j.mine ? c.mineSub(j.job_number, j.site) : c.offerSub(j.area ?? j.city ?? 'your area'), offerMode: c.offerMode(j.mode), offerAddress: c.offerAddress, needs: c.needs,
        accept: c.accept, decline: c.decline, whereTitle: c.whereTitle, doneNeeds: c.doneNeeds, clockTitle: c.clockTitle, clockNone: c.clockNone, noteLabel: c.noteLabel, noteSend: c.noteSend, checklistTitle: c.checklistTitle,
        checklistEmpty: c.checklistEmpty, checklistSave: c.checklistSave, photosEmpty: c.photosEmpty, issueTitle: c.issueTitle, issueSend: c.issueSend, minutes: j.minutes ? c.clockedTime(j.minutes) : null } });
    }
    case 'POST /crew/jobs/:id/checklist': { if (!id || !UUID.test(id)) return notFound(); await call('sub_checklist_save', { id, ticked: readTicked(ctx.body) }); return ok(COPY.job.checklistDone); }
    case 'POST /crew/jobs/:id/note': {
      if (!id || !UUID.test(id)) return notFound();
      const body = readNote(ctx.body); if (body.length < 2) return bad('Write a note first.');
      await call('sub_note_add', { id, body }); return ok(COPY.job.noteDone);
    }
    case 'POST /crew/jobs/:id/photo': {
      if (!id || !UUID.test(id)) return notFound();
      const p = readPhoto(ctx.body); if ('error' in p) return bad(p.error);
      // the job is asked before the file is stored, so nobody fills the storage with files of somebody else's job
      await uploadCompany({ session }, id);
      const saved = await storeFile(new File([p.bytes as BlobPart], 'photo'), `job-photos/${id}`, 'photo');
      if (!saved.ok) return fail(saved.message, 'refused', 422);
      await call('sub_photo_add', { id, kind: p.kind, key: saved.key });
      return ok(COPY.job.photoDone);
    }
    case 'POST /crew/jobs/:id/photos': {
      if (!id || !UUID.test(id)) return notFound();
      const company = await uploadCompany({ session }, id);
      return received(await receive({ headers: ctx.req.headers, owner: ownerOf.crew(company), place: 'crew-photo', file: field(ctx.body, 'file'), rule: 'photo', prefix: `job-photos/${id}`, about: id, perHour: 200,
        record: (key) => call('sub_photo_add', { id, kind: field(ctx.body, 'kind'), key }) }));
    }
    case 'POST /crew/jobs/:id/issue': {
      if (!id || !UUID.test(id)) return notFound();
      const i = readIssue(ctx.body); if (i.body.length < 5) return bad('Write what happened.');
      await call('sub_issue_add', { id, ...i }); return ok(COPY.job.issueDone);
    }
    case 'POST /crew/offers/:id/reply': {
      const a = readReply(ctx.body); if (!a || !id || !UUID.test(id)) return bad('Choose accept or decline.');
      await call('sub_offer_answer', { offer_id: id, accept: a.accept, reason: a.reason });
      return ok(a.accept ? COPY.job.accepted : COPY.job.declined);
    }

    case 'GET /crew/earnings': {
      const d = await call<{ rows: unknown[]; tips: unknown[]; totals: { waiting: number; sent: number; tips: number } }>('sub_earnings'); const c = COPY.earnings;
      return done({ ...d, copy: { title: c.title, sub: c.sub, statements: COPY.statements.open, waiting: c.waiting, sent: c.sent, tipsTitle: c.tipsTitle(dollars(d.totals.tips)), tipsEmpty: c.tipsEmpty, payoutsTitle: c.payoutsTitle, payoutsEmpty: c.payoutsEmpty } });
    }
    case 'GET /crew/statements': { const c = COPY.statements; return done({ rows: await call<unknown[]>('sub_statements'), copy: { title: c.title, sub: c.sub, empty: c.empty, pdf: c.pdf } }); }
    case 'GET /crew/statements/:id': {
      const s = /^[0-9a-f-]{36}$/.test(ctx.params.id ?? '') ? await call<Paper | null>('sub_statement_paper', { id: ctx.params.id }) : null;
      return s ? done({ type: 'application/pdf', name: `cleanguys-statement-${s.number}.pdf`, data: Buffer.from(await paperPdf(s)).toString('base64') }) : fail('That statement was not found.', 'not_found', 404);
    }
    case 'GET /crew/calendar': {
      const d = await call<{ custom: boolean }>('sub_calendar'); const c = COPY.calendar;
      return done({ ...d, copy: { title: c.title, sub: c.sub, nextTitle: c.nextTitle, hoursTitle: c.hoursTitle, hours: d.custom ? c.hoursCustom : c.hoursStandard, offTitle: c.offTitle, offEmpty: c.offEmpty, offNote: c.offNote } });
    }
    case 'POST /crew/hours': { await call('sub_hours_save', readHours(ctx.body)); return ok(COPY.calendar.hoursDone); }
    case 'POST /crew/time-off': {
      const t = readTimeOff(ctx.body); if (!t) return bad('Write the first day, like 2026-12-24.');
      if (t.action === 'remove') { await call('sub_time_off', { action: 'remove', id: t.id }); return ok(COPY.calendar.offRemoved); }
      await call('sub_time_off', { from: t.from, to: t.to, reason: t.reason }); return ok(COPY.calendar.offDone);
    }
    case 'GET /crew/guide': {
      const g = await learn.publicGuide('fleet').catch(() => null);
      return g ? done(forApps(g)) : fail(COPY.guide.missing, 'not_found', 404);
    }
    case 'GET /crew/file': {
      const key = readFileKey(new URL(ctx.req.url).searchParams.get('key'));
      if (!key) return notFound();
      const allowed = await call<{ ok: boolean }>('sub_file_ok', { key }).then((x) => x.ok).catch(() => false);
      if (!allowed) return notFound();
      const f = await documents().get(key);
      if (!f) return (await wentOnTime(key)) ? fail(GONE, 'not_found', 404) : notFound();
      const bytes = f.body as Uint8Array;
      if (bytes.byteLength > MAX_FILE) return fail('This file is too large to show here.', 'refused', 413);
      return done({ content_type: f.contentType, data: Buffer.from(bytes).toString('base64') });
    }

    case 'GET /crew/site': {
      const d = await call<SitePlan & { on: boolean; fee_pct: number; domain_price_cents: number; service_limit: number | null; services: unknown[]; leads: unknown[]; site: { domain: { name: string | null; live: boolean; txt_name: string; token: string } } | null }>('wl_site_get'); const c = COPY.site, dm = d.site?.domain;
      const price = `${dollars(d.domain_price_cents)} a month`;
      return done({ ...d, plan_card: planForApp(d, paymentsReady()), copy: { title: c.title, off: c.off, notReady: c.notReady, sub: c.sub(d.fee_pct), statusTitle: c.statusTitle, live: c.live, offline: c.offline, draft: c.draft, brandTitle: c.brandTitle, setupTitle: c.setupTitle,
        pricesLegend: c.pricesLegend, noFloor: c.noFloor, leadsTitle: c.leadsTitle(d.leads.length), leadsEmpty: c.leadsEmpty, domainTitle: c.domainTitle, domainFree: c.domainFree, price, limit: d.service_limit !== null && d.services.length > d.service_limit ? c.limit(d.service_limit) : '',
        domainRecords: c.domainRecords, domainRecord: dm?.name ? c.domainRecord(dm.txt_name, dm.token) : '', domainAlias: c.domainAlias, domainState: dm?.name ? (dm.live ? c.domainServes(dm.name) : c.domainWaits(dm.name)) : '',
        // read by the apps installed before Pro
        domainSubscribe: dm?.name ? c.domainWaits(dm.name) : '', domainEnded: c.domainWaits(dm?.name ?? 'Your domain') } });
    }
    case 'POST /crew/site': {
      const b = readSite(ctx.body);
      const refused = colourRefusal(b.color); if (refused) return fail(refused, 'bad_request', 400);
      let logo: string | undefined;
      if (b.logo) {
        const home = await call<{ company: { id: string } }>('sub_home');
        const saved = await storeFile(new File([b.logo as BlobPart], 'logo'), `site-logos/${home.company.id}`, 'photo');
        if (!saved.ok) return fail(saved.message, 'refused', 422);
        logo = saved.key;
      }
      const rest = Object.fromEntries(Object.entries(b).filter(([k]) => k !== 'logo'));
      const res = await call<{ missing?: string[] }>('wl_site_save', { ...rest, logo_key: logo });
      return ok(res.missing?.length ? COPY.site.savedMissing(res.missing) : COPY.site.saved);
    }
    case 'POST /crew/site/publish': {
      const live = readLive(ctx.body); if (live === null) return bad('Choose live or offline.');
      await call('wl_site_publish', { live }); return ok(live ? COPY.site.publishedLive : COPY.site.publishedDraft);
    }
    case 'POST /crew/site/domain': {
      const domain = readDomain(ctx.body);
      await call('wl_domain_set', { domain }); return ok(domain ? COPY.site.domainSaved : COPY.site.domainRemoved);
    }
    case 'POST /crew/site/domain/check': { const o = await checkDomainWith(call); return o.ok ? ok(o.message) : fail(o.message, 'refused', 422); }
    case 'POST /crew/site/plan': {
      const what = String((ctx.body as { do?: unknown } | null)?.do ?? '');
      if (what === 'cancel' || what === 'resume') { const o = await changePlanWith(call, what); return o.ok ? ok(o.message) : fail(o.message, 'refused', 422); }
      if (what !== 'choose' && what !== 'pay') return bad('Choose what to do with your plan.');
      return planPage(call);
    }
    case 'POST /crew/site/domain/subscribe': return planPage(call);
    case 'POST /crew/site/domain/cancel': { const o = await changePlanWith(call, 'cancel'); return o.ok ? ok(o.message) : fail(o.message, 'refused', 422); }
    case 'GET /crew/site/leads/:id': {
      if (!id || !UUID.test(id)) return notFound();
      const l = await call<{ floor_cents: number | null } | null>('wl_lead_get', { id });
      if (!l) return notFound();
      const c = COPY.lead;
      return done({ ...l, copy: { requestTitle: c.requestTitle, quoteSendTitle: c.quoteSendTitle, quoteHelp: c.quoteHelp(l.floor_cents ? c.floor(dollars(l.floor_cents)) : ''), note: c.note } });
    }
    case 'POST /crew/site/leads/:id/quote': {
      if (!id || !UUID.test(id)) return notFound();
      const q = readQuote(ctx.body); if (!q.lines.length) return bad('Add at least one line with a price.');
      await call('wl_quote_send', { id, ...q }); return ok(COPY.lead.quoteDone);
    }
  }
  return fail('Not found.', 'not_found', 404);
}

export const mobileModule: MobileModule = { routes, handle };
