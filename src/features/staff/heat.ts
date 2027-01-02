// How hot a lead is comes from the database, with the reasons and the order (app.lead_heat_of, platform REQ-046). Here are only the words.
export interface Heat { score: number; level: 'hot' | 'warm' | 'cool'; why: string[] }
const LEVEL = { hot: 'Hot', warm: 'Warm', cool: 'Can wait' } as const;
/** "Hot: asked for a price, left a phone number"; nothing for a closed lead. */
export const heatLine = (h: Heat): string | null => (h.why.length ? `${LEVEL[h.level]}: ${h.why.join(', ')}` : null);
