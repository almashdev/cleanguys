import 'server-only';
import { createLeadsRoute, leadOp, type LeadsDeps } from '@almash/kit/leads/server';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { rateHit, rateKey } from './request';
import { staff } from './session';

// A form left unfinished (REQ-112): the contact typed into it, kept by the site's /api/lead/typed and the app. The database (lead_typed) makes a
// lead of it when the person does not send the form. Nothing is ever written to them by the site.
const deps: LeadsDeps = {
  rpc: async <T,>(name: Parameters<LeadsDeps['rpc']>[0], p: Record<string, unknown>) =>
    (name === 'lead_typed' || name === 'lead_form_done' || name === 'lead_forget' ? server<T>(name, p) : (null as T)),   // no phone box here
  forms: { quote: { finish: false }, contact: { finish: false } },
  visitor: async () => (await rateKey()) ?? 'unknown', limit: async (action, max) => rateHit(action, await rateKey(), max, '1 hour'),
  account: async () => null, staff: async () => !!(await staff()), allowHeadless: env.appEnv !== 'production'
};
export const unsentRoute = createLeadsRoute(deps);
export const unsentFromApp = (b: unknown) => leadOp({ ...deps, staff: undefined }, b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
