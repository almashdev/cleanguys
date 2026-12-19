import { lensStaff } from '@/server/lens';

// Lens for Admin and Sales (REQ-103): reads and the Watch page actions through the door.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) { return (await lensStaff()).GET(req); }
export async function POST(req: Request) { return (await lensStaff()).POST(req); }
