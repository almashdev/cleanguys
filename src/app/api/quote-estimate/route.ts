import { server } from '@/lib/db';
import { rateKey } from '@/server/request';

// The price range for the services and answers in the quote form, or null when an Admin has not set the rates.
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { services?: unknown; details?: unknown; property_type?: unknown } | null;
  const services = Array.isArray(b?.services) ? b.services.filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]{2,60}$/.test(s)).slice(0, 30) : [];
  const details = b?.details && typeof b.details === 'object' && !Array.isArray(b.details) ? b.details : {};
  const estimate = services.length
    ? await server('quote_estimate', { services, details, property_type: typeof b?.property_type === 'string' ? b.property_type.slice(0, 20) : 'house', rate_key: await rateKey(req.headers) }).catch(() => null)
    : null;
  return Response.json({ estimate: estimate ?? null }, { headers: { 'cache-control': 'no-store' } });
}
