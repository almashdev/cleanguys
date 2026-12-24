'use client';
import { usePathname } from 'next/navigation';
import { ChatWidget } from '@almash/kit/chat/widget';
import '@almash/kit/chat/chat.css';
import '@almash/kit/ui/float.css';

const PRIVATE = /^\/(admin|staff|account|fleet|sign-in|sso|my-request|review|refer|unsubscribe|pay|sign|invoice|subcontractor|investor|tip|q|wl)(\/|$)/;
/** The live chat bubble on public pages only. */
export function PublicChat() {
  const path = usePathname() ?? '/';
  if (PRIVATE.test(path)) return null;
  return <ChatWidget brand="CleanGuys" page={path} />;
}
