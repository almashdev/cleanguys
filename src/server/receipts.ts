import 'server-only';
import { documents } from '@/integrations/esign';
import { storeFile } from './sub';

const TYPE: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg' };
export interface StoredReceipt { receipt_key: string; receipt_type: string; receipt_name: string }
/** The receipt of an expense: read from its own bytes, kept in the private store under a key the server makes. */
export async function storeReceipt(file: File): Promise<{ ok: true; receipt: StoredReceipt } | { ok: false; message: string }> {
  const r = await storeFile(file, 'receipts', 'document');
  if (!r.ok) return r;
  return { ok: true, receipt: { receipt_key: r.key, receipt_type: TYPE[r.key.split('.').pop() ?? ''] ?? '', receipt_name: (file.name || 'receipt').replace(/[^\w .()-]+/g, ' ').trim().slice(0, 120) || 'receipt' } };
}
/** A file nobody points to any more: the save was refused, or another one took its place. */
export const dropReceipt = (key: string) => documents().delete(key).catch(() => undefined);
