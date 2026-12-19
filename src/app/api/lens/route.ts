import { lensIngest } from '@/server/lens';

// Lens recorder (REQ-103, kit lens/server.ts): size cap, bot check and pace there, consent and public pages in the browser.
export const dynamic = 'force-dynamic';
export const POST = lensIngest.POST;
