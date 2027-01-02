import { redirect } from 'next/navigation';

// Messages became part of the inbox (0234). An old link to one text conversation opens that conversation.
export default async function Messages({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const { id } = await searchParams;
  redirect(typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) ? `/staff/inbox?c=text:${id}` : '/staff/inbox');
}
