#!/usr/bin/env node
// A stand-in for the client and crew sign-in service (GoTrue) and the private file storage, for local and CI runs only.
// Data is in memory. Never used in production.
//   POST /__user {email, unconfirmed?, password?, banned?}  makes the user and answers {cookie: {name, value}}: put it in the browser and it is signed in
//   GET  /__link?email=                 the last sign-in link "sent" to an address
//   GET  /__state                       how many users and files there are, for checks
//   /auth/v1/*      otp, verify, token (pkce, password, refresh_token), signup, recover, resend, user, logout, admin user delete, admin generate_link
//   /storage/v1/*   upload, download, remove, signed links (one or many)
import { createServer } from 'node:http';
import { createHash, randomUUID } from 'node:crypto';

const PORT = Number(process.env.FAKE_SUPABASE_PORT ?? 3194);
const ORIGIN = `http://127.0.0.1:${PORT}`;
const users = new Map(); // email -> user
const passwords = new Map();
const access = new Map(); // access token -> user id
const refresh = new Map(); // refresh token -> user id
const links = new Map(); // email -> last link
const waiting = new Map(); // link token -> {email, challenge}
const codes = new Map(); // auth code -> {email, challenge}
const files = new Map(); // bucket/key -> {body, type}
const signed = new Map(); // token -> {path, until}

const norm = (e) => String(e ?? '').trim().toLowerCase();
function userOf(email, confirmed = true) {
  const e = norm(email);
  if (!users.has(e)) { const now = new Date().toISOString(); users.set(e, { id: randomUUID(), aud: 'authenticated', role: 'authenticated', email: e, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {}, identities: [], created_at: now, updated_at: now }); }
  const u = users.get(e);
  if (confirmed) u.email_confirmed_at = u.confirmed_at = u.email_confirmed_at ?? new Date().toISOString();
  return u;
}
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
function session(u) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, exp, jti: randomUUID() })}.${b64({ fake: 1 })}`;
  const again = randomUUID();
  access.set(token, u.id); refresh.set(again, u.id);
  return { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: again, user: u };
}
const byId = (id) => [...users.values()].find((u) => u.id === id);
const caller = (req) => byId(access.get(String(req.headers.authorization ?? '').replace(/^Bearer /i, '')));
// the browser calls the sign-in service from the site's own address
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, apikey, content-type, x-client-info, x-supabase-api-version', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };

createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', ORIGIN); const p = u.pathname; const m = req.method;
  const json = (status, body) => { res.writeHead(status, { 'content-type': 'application/json', ...CORS }); res.end(JSON.stringify(body)); };
  const no = (status, code, msg) => json(status, { code: status, error_code: code, msg });
  if (m === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const body = () => { try { return JSON.parse(raw.toString('utf8') || '{}'); } catch { return {}; } };

  if (p === '/__user' && m === 'POST') {
    const b = body(); if (!b.email) return json(400, { error: 'email' });
    const made = userOf(b.email, !b.unconfirmed); if (b.password) passwords.set(made.email, b.password); if (b.banned) made.banned_until = '2099-01-01T00:00:00Z';
    const s = session(made);
    // the name and the coding @supabase/ssr reads: sb-<first part of the host>-auth-token
    return json(200, { user: s.user, access_token: s.access_token, cookie: { name: 'sb-127-auth-token', value: `base64-${b64(s)}` } });
  }
  if (p === '/__link') return json(200, { link: links.get(norm(u.searchParams.get('email'))) ?? null });
  if (p === '/__state') return json(200, { users: users.size, files: files.size });

  if (p.startsWith('/auth/v1/')) {
    const at = p.slice('/auth/v1'.length);
    if (at === '/health') return json(200, { name: 'GoTrue', version: 'fake' });
    if (['/otp', '/recover', '/resend', '/magiclink'].includes(at) && m === 'POST') {
      const b = body(); const email = norm(b.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return no(400, 'validation_failed', 'Unable to validate email address: invalid format');
      if (email.startsWith('slow-down')) return no(429, 'over_email_send_rate_limit', 'For security purposes, you can only request this after 60 seconds.');
      const token = randomUUID(); waiting.set(token, { email, challenge: b.code_challenge ?? null });
      links.set(email, `${ORIGIN}/auth/v1/verify?token=${token}&type=magiclink&redirect_to=${encodeURIComponent(u.searchParams.get('redirect_to') ?? '')}`);
      return json(200, {});
    }
    if (at === '/verify' && m === 'GET') {
      const w = waiting.get(u.searchParams.get('token')); waiting.delete(u.searchParams.get('token'));
      const to = new URL(u.searchParams.get('redirect_to') || 'http://localhost/');
      if (w) { const code = randomUUID(); codes.set(code, w); userOf(w.email); to.searchParams.set('code', code); }
      else { to.searchParams.set('error', 'access_denied'); to.searchParams.set('error_code', 'otp_expired'); to.searchParams.set('error_description', 'Email link is invalid or has expired'); }
      res.writeHead(303, { location: to.toString() }); return res.end();
    }
    if (at === '/admin/generate_link' && m === 'POST') {
      if (req.headers.apikey !== (process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'local-service')) return no(403, 'not_admin', 'User not allowed');
      const b = body(), email = norm(b.email), type = users.has(email) ? 'magiclink' : 'signup', user = { ...userOf(email, false) }, token = randomUUID();
      waiting.set(token, { email, id: user.id });
      return json(200, { ...user, action_link: `${ORIGIN}/auth/v1/verify?token=${token}&type=${type}`, email_otp: '000000', hashed_token: token, redirect_to: '', verification_type: type });
    }
    if (at === '/verify' && m === 'POST') {
      const w = waiting.get(body().token_hash), x = w && byId(w.id); waiting.delete(body().token_hash);
      if (!x) return no(403, 'otp_expired', 'Email link is invalid or has expired');
      if (x.banned_until) return no(403, 'user_banned', 'User is banned');
      return json(200, session(userOf(x.email)));
    }
    if (at === '/token' && m === 'POST') {
      const b = body(); const kind = u.searchParams.get('grant_type');
      if (kind === 'pkce') {
        const c = codes.get(b.auth_code); codes.delete(b.auth_code);
        if (!c || c.challenge !== createHash('sha256').update(String(b.code_verifier ?? '')).digest('base64url')) return no(400, 'bad_code_verifier', 'code challenge does not match previously saved code verifier');
        return json(200, session(userOf(c.email)));
      }
      if (kind === 'refresh_token') { const x = byId(refresh.get(b.refresh_token)); return x ? json(200, session(x)) : no(400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found'); }
      if (kind === 'password') { const e = norm(b.email); return passwords.has(e) && passwords.get(e) === b.password ? json(200, session(userOf(e))) : no(400, 'invalid_credentials', 'Invalid login credentials'); }
      return no(400, 'validation_failed', 'unsupported grant');
    }
    if (at === '/signup' && m === 'POST') { const b = body(); passwords.set(norm(b.email), b.password); return json(200, userOf(b.email, false)); }
    if (at === '/user' && (m === 'GET' || m === 'PUT')) { const me = caller(req); return me ? json(200, me) : no(401, 'bad_jwt', 'invalid JWT'); }
    if (at === '/logout' && m === 'POST') { const me = caller(req); if (me) for (const t of [access, refresh]) for (const [k, id] of t) if (id === me.id) t.delete(k); res.writeHead(204, CORS); return res.end(); }
    if (at.startsWith('/admin/users/') && (m === 'DELETE' || m === 'GET')) {
      if (req.headers.apikey !== (process.env.SUPABASE_SERVICE_ROLE_KEY ?? 'local-service')) return no(403, 'not_admin', 'User not allowed');
      const x = byId(at.split('/').pop()); if (!x) return no(404, 'user_not_found', 'User not found');
      if (m === 'GET') return json(200, x);
      users.delete(x.email); passwords.delete(x.email); for (const t of [access, refresh]) for (const [k, id] of t) if (id === x.id) t.delete(k);
      return json(200, x);
    }
    return no(404, 'not_found', `the fake sign-in service has no ${m} ${at}`);
  }

  if (p.startsWith('/storage/v1/object')) {
    const at = decodeURIComponent(p.slice('/storage/v1/object'.length).replace(/^\//, ''));
    const sign = (path) => { const t = randomUUID(); signed.set(t, { path, until: Date.now() + Number(body().expiresIn ?? 60) * 1000 }); return `/object/sign/${path}?token=${t}`; };
    const send = (path) => { const f = files.get(path); if (!f) return json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' }); res.writeHead(200, { 'content-type': f.type, 'cache-control': 'no-store', ...CORS }); res.end(f.body); };
    if (at.startsWith('sign/')) {
      const path = at.slice(5);
      if (m === 'GET') { const s = signed.get(u.searchParams.get('token')); return s && s.path === path && s.until > Date.now() ? send(path) : json(400, { statusCode: '400', error: 'InvalidJWT', message: 'jwt expired' }); }
      const many = body().paths;
      if (Array.isArray(many)) return json(200, many.map((k) => (files.has(`${path}/${k}`) ? { path: k, signedURL: sign(`${path}/${k}`), error: null } : { path: k, signedURL: null, error: 'Either the object does not exist or you do not have access to it' })));
      return files.has(path) ? json(200, { signedURL: sign(path) }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    }
    if (m === 'POST' || m === 'PUT') {
      if (m === 'POST' && files.has(at) && req.headers['x-upsert'] !== 'true') return json(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      files.set(at, { body: raw, type: String(req.headers['content-type'] ?? 'application/octet-stream') });
      return json(200, { Id: randomUUID(), Key: at });
    }
    if (m === 'DELETE' && !raw.length) return files.delete(at) ? json(200, { message: 'Successfully deleted' }) : json(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
    if (m === 'DELETE') { const gone = (body().prefixes ?? []).filter((k) => files.delete(`${at}/${k}`)); return json(200, gone.map((name) => ({ name }))); }
    if (m === 'GET') return send(at.replace(/^authenticated\//, ''));
  }
  return json(404, { error: `the fake service has no ${m} ${p}` });
}).listen(PORT, '127.0.0.1', () => console.log(`fake sign-in and storage on ${ORIGIN}`));
