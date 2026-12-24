/** A stored word as people read it: "window_cleaning" and "window-cleaning" are "Window cleaning". */
export const plainWord = (s: string | null | undefined): string => { const t = (s ?? '').replace(/[_-]+/g, ' ').trim(); return t ? t[0]!.toUpperCase() + t.slice(1) : ''; };
