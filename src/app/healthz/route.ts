// Container health for Docker: the process answers. (Database and schema health is /api/health.)
export function GET() { return new Response('ok', { headers: { 'content-type': 'text/plain', 'cache-control': 'no-store' } }); }
