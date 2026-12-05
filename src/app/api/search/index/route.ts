import { searchItems } from '@/features/search/items';

// The public search list: pages, services, questions and sign-in doors. No cookies, cached.
export function GET() {
  return Response.json({ items: searchItems() }, { headers: { 'cache-control': 'public, max-age=300' } });
}
