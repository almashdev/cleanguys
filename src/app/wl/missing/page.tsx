import { notFound } from 'next/navigation';

// Anything on a partner host that is not one of its pages.
export default function Missing() { notFound(); }
