import { redirect } from 'next/navigation';

// Messages became part of the inbox (0232). Old links and bookmarks lead there.
export default function Messages() { redirect('/staff/inbox'); }
