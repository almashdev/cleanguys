/** A stored word as people read it: "window_cleaning" and "window-cleaning" are "Window cleaning". */
export const plainWord = (s: string | null | undefined): string => { const t = (s ?? '').replace(/[_-]+/g, ' ').trim(); return t ? t[0]!.toUpperCase() + t.slice(1) : ''; };
/** "north-york" as "North York", for a place name. */
export const areaWord = (s: string): string => s.replace(/[_-]+/g, ' ').replace(/(^|\s)\S/g, (c) => c.toUpperCase());
