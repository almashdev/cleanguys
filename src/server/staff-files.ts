import type { Role } from './session';

// The private files staff may open, by their folder: the same people as the pages that show them (the door's role for each). Photos of a
// quote request are for Sales; company documents, job photos, evidence and partner logos are on pages every role reads.
const FILE = /^(sub-docs|job-photos|quote-photos|site-logos|evidence)\/[a-z0-9/-]+\.(jpg|png|pdf)$/;
const ALL: readonly Role[] = ['admin', 'sales', 'dispatch', 'finance'];
const WHO: Record<string, readonly Role[]> = { 'quote-photos': ['admin', 'sales'], 'sub-docs': ALL, 'job-photos': ALL, 'site-logos': ALL, evidence: ALL };
export const mayOpenFile = (role: Role, key: string): boolean => FILE.test(key) && (WHO[key.split('/')[0]!]?.includes(role) ?? false);
