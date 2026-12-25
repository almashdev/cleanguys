import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface FileData { type: string; name: string; data: string }
/** A file the server sent as base64: an image comes back as a data address to show here; anything else (a PDF) is saved to
 *  the cache and handed to the phone's own viewer. Returns words to show when it failed. */
export async function openFile(f: FileData): Promise<{ image: string | null; error: string | null }> {
  if (f.type.startsWith('image/')) return { image: `data:${f.type};base64,${f.data}`, error: null };
  try {
    const file = new File(Paths.cache, f.name.replace(/[^A-Za-z0-9._-]/g, '-'));
    if (file.exists) file.delete();
    file.create(); file.write(Uint8Array.from(atob(f.data), (ch) => ch.charCodeAt(0)));
    if (!(await Sharing.isAvailableAsync())) return { image: null, error: 'This phone cannot open a PDF from here.' };
    await Sharing.shareAsync(file.uri, { mimeType: f.type, dialogTitle: f.name });
    return { image: null, error: null };
  } catch { return { image: null, error: 'The file could not be opened. Check your signal and try again.' }; }
}
