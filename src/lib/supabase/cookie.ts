/** The session cookie of a client or an older crew company: read by this server only, never by a script on the page. */
export const SESSION_COOKIE = { httpOnly: true, secure: process.env.INSECURE_COOKIES !== '1', sameSite: 'lax' as const, path: '/' }
