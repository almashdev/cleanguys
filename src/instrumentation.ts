// How long each staff page takes to open (0234, kit page-time): the pattern of its address and the milliseconds, no person. An Admin gets one To do a day at most.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { watchPages } = await import('@almash/kit/page-time');
  watchPages({ save: async (rows) => (await import('@/lib/db')).server('page_time_add', rows as unknown as Record<string, unknown>) });
}

// The server's own request errors (0063; CarmaCars release 50, 4701): kept beside the browser's crashes, one To do per
// error, read by self-healing. Not-found and redirect signals are left out (kit serverErrorRow).
export async function onRequestError(err: unknown, request: { path?: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { serverErrorRow } = await import('@almash/kit/client-error');
  const row = serverErrorRow(err, request);
  if (!row) return;
  const { server } = await import('@/lib/db');
  await server('kit_site_error_log', { p: row }).catch(() => {});
}
