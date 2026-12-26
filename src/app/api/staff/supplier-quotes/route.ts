import { staff } from '@/server/session';
import { supplierQuotes } from '@/server/supplier-quotes';

// Supplier prices (kit supplier-quotes): GET ?file= gives the file of a quote, POST saves. The database checks the role.
export const dynamic = 'force-dynamic';
export const GET = async (req: Request) => supplierQuotes(req, await staff());
export const POST = GET;
