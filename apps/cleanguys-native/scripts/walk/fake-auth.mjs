// The sign-in and file service of the app walk (scripts/walk.mjs): the few Supabase Auth calls the site's mobile API makes
// (password, refresh, who is this, sign out, sign up, email link, reset) and its private storage bucket, in memory.
// Every address signs in with the password "walk-password". Local only: it proves nothing about a real person.
import { createServer } from 'node:http';

const b64 = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const idOf = (email) => { const h = Buffer.from(email).toString('hex').padEnd(32, '0'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const userOf = (email) => ({ id: idOf(email), aud: 'authenticated', role: 'authenticated', email, email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' });
/** The access token of an address: three parts like a real one, the address in the middle, no signature worth the name. */
export const accessToken = (email) => `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ email, sub: idOf(email), exp: 4102444800 })}.${b64('walk-signature')}`;
const emailOf = (jwt) => { try { return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString()).email ?? null; } catch { return null; } };
const session = (email) => ({ access_token: accessToken(email), refresh_token: Buffer.from(email).toString('base64url'), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, user: userOf(email) });

export function startFakeAuth(port) {
  const files = new Map();
  const server = createServer(async (req, res) => {
    const chunks = []; for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks); const url = new URL(req.url ?? '/', 'http://auth.test'); const path = url.pathname;
    const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    const body = () => { try { return JSON.parse(raw.toString() || '{}'); } catch { return {}; } };
    if (path === '/auth/v1/token') {
      const b = body();
      if (url.searchParams.get('grant_type') === 'refresh_token') return json(200, session(Buffer.from(String(b.refresh_token), 'base64url').toString()));
      return b.password === 'walk-password' ? json(200, session(String(b.email).toLowerCase())) : json(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
    }
    if (path === '/auth/v1/user') { const e = emailOf((req.headers.authorization ?? '').replace('Bearer ', '')); return e ? json(200, userOf(e)) : json(401, { msg: 'invalid token' }); }
    if (path === '/auth/v1/signup') return json(200, { ...userOf(String(body().email)), email_confirmed_at: null });
    if (['/auth/v1/otp', '/auth/v1/recover'].includes(path)) return json(200, {});
    if (path === '/auth/v1/logout') { res.writeHead(204); return res.end(); }
    const obj = /^\/storage\/v1\/object\/(?:(sign|authenticated|public)\/)?([^/]+)(?:\/(.+))?$/.exec(path);
    if (obj) {
      const [, mode, bucket, key] = obj;
      if (mode === 'sign' && req.method === 'POST') {
        const sign = (k) => `/object/sign/${bucket}/${k}?token=walk`;
        return key ? json(200, { signedURL: sign(key) }) : json(200, (body().paths ?? []).map((k) => ({ path: k, signedURL: sign(k), error: null })));
      }
      if (req.method === 'POST' || req.method === 'PUT') {
        const type = String(req.headers['content-type'] ?? 'application/octet-stream');
        files.set(decodeURIComponent(key), { type, body: raw }); return json(200, { Key: `${bucket}/${key}`, Id: key });
      }
      const f = files.get(decodeURIComponent(key ?? ''));
      if (!f) return json(404, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      res.writeHead(200, { 'content-type': f.type, 'access-control-allow-origin': '*' }); return res.end(f.body);
    }
    return json(404, { message: 'not part of the walk' });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
