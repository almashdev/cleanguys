'use client';
import { usePathname } from 'next/navigation';
import { ChatWidget } from '@almash/kit/chat/widget';
import '@almash/kit/chat/chat.css';
import '@almash/kit/ui/float.css';
import { isPrivatePath } from '@/lib/site';
import { chatLines } from './nudges';

/** The live chat bubble on public pages only. */
export function PublicChat() {
  const path = usePathname() ?? '/';
  if ((isPrivatePath(path) || path === '/wl' || path.startsWith('/wl/'))) return null;
  return <ChatWidget brand="CleanGuys" page={path} nudges={chatLines} />;
}
