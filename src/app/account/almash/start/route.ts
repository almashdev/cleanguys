import { almashLogin } from '@/server/almash-login';

// Off to the Almash hub to sign in (REQ-114). The proxy lets this through signed out.
export const dynamic = 'force-dynamic';
export const GET = (req: Request) => almashLogin().start(req);
