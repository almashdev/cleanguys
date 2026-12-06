'use server';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { checkUpload, storageKey, type UploadRule } from '@almash/kit/security';
import { door, showable } from '@/lib/db';
import { documents } from '@/integrations/esign';
import { staff } from '@/server/session';
import type { ActionState } from '@/server/actions/staff';

// Staff > Company documents (Admin only): the file is checked here (size, and what it is read from its bytes), stored under
// a key the server makes, then the database records it as the document's next version. The database refuses a non-Admin.
const MAX = 20 * 1024 * 1024;
const RULE: UploadRule = { kind: 'image_or_pdf', maxBytes: MAX };

export async function saveCompanyDocument(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try {
    await door(s, 'admin_do', 'company_document_save', { id: String(f.get('id') ?? ''), title: String(f.get('title') ?? ''), kind: String(f.get('kind') ?? 'other'), notes: String(f.get('notes') ?? ''),
      expires_on: String(f.get('expires_on') ?? ''), archived: String(f.get('archived') ?? '') });
  } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/staff/company-documents');
  return { ok: true, message: f.get('id') ? 'Saved.' : 'Added. Now add its file.' };
}

export async function addCompanyDocumentFile(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const file = f.get('file');
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose a PDF, PNG or JPEG file first.' };
  if (file.size > MAX) return { ok: false, message: 'The file is larger than 20 MB.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkUpload(bytes, RULE);
  if (!check.ok) return { ok: false, message: 'Upload a PDF, PNG or JPEG file.' };
  const key = storageKey('company-documents', check.ext);
  try {
    // the database refuses a non-Admin before anything is stored
    await door(s, 'admin_read', 'company_documents', {});
    await documents().put(key, bytes, check.contentType);
    await door(s, 'admin_do', 'company_document_file_add', { document: String(f.get('document') ?? ''), key, content_type: check.contentType, size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'), note: String(f.get('note') ?? '').slice(0, 500) });
  } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/staff/company-documents');
  return { ok: true, message: 'Saved as the new version.' };
}
