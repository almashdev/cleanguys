import 'server-only';
import { crossSiteWriteRefused } from '@almash/kit/security';
import { createSupplierQuotes } from '@almash/kit/supplier-quotes/server';
import { documents } from '@/integrations/esign';
import { door, Refusal } from '@/lib/db';
import type { DoorNames } from '@/lib/db/types';

// Supplier prices side by side (kit supplier-quotes, REQ-112): what companies ask for a job, and supplies. The database decides who works with them.
export const supplierQuotes = createSupplierQuotes<{ id: string; aal: string }>({
  door: (staff, kind, name, p) => door(staff, kind, name as DoorNames[typeof kind], p),
  store: async () => documents(),
  isRefusal: (e) => e instanceof Refusal,
  crossSite: (req) => { const u = new URL(req.url); return crossSiteWriteRefused(req.method, `${u.protocol}//${req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? u.host}${u.pathname}`, req.headers.get('origin'), req.headers.get('sec-fetch-site')); }
});
