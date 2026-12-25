import { almashLogin } from '@/server/almash-login';

// Back from the Almash hub: the proof is checked and CleanGuys' own session opens, then the page the client wanted.
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => almashLogin().callback(req);
