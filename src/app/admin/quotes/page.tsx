import { redirect } from 'next/navigation';

// Quotes are built and sent in the staff portal now (lines, HST, deposit, signature): one place for every role.
export default function AdminQuotesPage() { redirect('/staff/quotes'); }
