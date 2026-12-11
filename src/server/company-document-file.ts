import 'server-only';
import { createHash } from 'node:crypto';
import { checkUpload, storageKey, type UploadRule } from '@almash/kit/security';
import { door, type DoorUser } from '@/lib/db';
import { documents } from '@/integrations/esign';

export const COMPANY_DOC_MAX = 20 * 1024 * 1024;
const RULE: UploadRule = { kind: 'image_or_pdf', maxBytes: COMPANY_DOC_MAX };

/** A company document's next version: the bytes are checked (size, and what they are read from the bytes), stored under a
 *  key the server makes, then the database records them. The database refuses a non-Admin before anything is stored. Throws
 *  the database's refusal; returns the words to show when the file itself is not allowed. */
export async function addCompanyDocumentVersion(s: DoorUser, bytes: Uint8Array, document: string, note: string): Promise<string | null> {
  if (bytes.length > COMPANY_DOC_MAX) return 'The file is larger than 20 MB.';
  const check = checkUpload(bytes, RULE);
  if (!check.ok) return 'Upload a PDF, PNG or JPEG file.';
  const key = storageKey('company-documents', check.ext);
  await door(s, 'admin_read', 'company_documents', {});
  await documents().put(key, bytes, check.contentType);
  await door(s, 'admin_do', 'company_document_file_add', { document, key, content_type: check.contentType, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), note: note.slice(0, 500) });
  return null;
}
