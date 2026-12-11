'use server';
import { revalidatePath } from 'next/cache';
import { door, showable } from '@/lib/db';
import { addCompanyDocumentVersion, COMPANY_DOC_MAX } from '@/server/company-document-file';
import { staff } from '@/server/session';
import type { ActionState } from '@/server/actions/staff';

// Staff > Company documents (Admin only): the file is checked here (size, and what it is read from its bytes), stored under
// a key the server makes, then the database records it as the document's next version. The database refuses a non-Admin.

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
  if (file.size > COMPANY_DOC_MAX) return { ok: false, message: 'The file is larger than 20 MB.' };
  try {
    const refused = await addCompanyDocumentVersion(s, new Uint8Array(await file.arrayBuffer()), String(f.get('document') ?? ''), String(f.get('note') ?? ''));
    if (refused) return { ok: false, message: refused };
  } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/staff/company-documents');
  return { ok: true, message: 'Saved as the new version.' };
}
