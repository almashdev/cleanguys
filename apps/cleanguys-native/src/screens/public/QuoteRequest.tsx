import type { ScreenProps } from '../../slice';
import { ClientQuoteForm } from '../client/ClientQuoteForm';

// The free estimate form opened from a page or a pull: the Quote tab's form, started with what the link names.
export function QuoteRequest({ params }: ScreenProps) { return <ClientQuoteForm q={params} />; }
