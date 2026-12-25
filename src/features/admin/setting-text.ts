/** A setting that is a table (hours by day, checklists by service): edited as its text. */
export const isTable = (v: unknown): boolean => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A setting as the Settings page and the phone app put it in a box: a list as "10, 15, 20". app.setting_fit (0112) reads it back. */
export const settingText = (v: unknown): string => (v === null || v === undefined ? '' : Array.isArray(v) ? v.join(', ') : isTable(v) ? JSON.stringify(v, null, 2) : String(v));
