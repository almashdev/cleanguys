import { staff } from '@/server/session';
import { signDocs } from '@/server/sign-docs';

// One document to sign: GET the PDF (?what=signed), POST save, send, remind, link, withdraw, reopen and copy.
export const dynamic = 'force-dynamic';
export const GET = async (req: Request, ctx: { params: Promise<{ id: string }> }) => signDocs.staffDoc(req, await staff(), (await ctx.params).id);
export const POST = GET;
