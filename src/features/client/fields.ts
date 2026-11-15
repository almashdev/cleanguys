// The field and label classes of the client forms. A plain module (not a client one) so server pages can build on
// them: a value exported from a client module reaches a server page as a reference, never as its text.
export const field = 'mt-1 block min-h-12 w-full rounded-md border border-border bg-background px-3 text-base text-foreground';
export const labelCls = 'block text-sm font-semibold text-foreground';
