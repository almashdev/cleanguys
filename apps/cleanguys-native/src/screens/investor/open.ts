import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';
import { fileName, type InvestorOpen } from '../../api/investor';

/** Opens a library document with the phone's own viewer: a PDF is downloaded to the cache and handed to the share and preview sheet; a deck is a link to its own address (not a CleanGuys page). */
export async function openDocument(o: InvestorOpen, title: string): Promise<string | null> {
  try {
    if (o.kind === 'link') { await Linking.openURL(o.url); return null; }
    const file = await File.downloadFileAsync(o.url, new File(Paths.cache, fileName(title)), { idempotent: true });
    if (!(await Sharing.isAvailableAsync())) return 'This phone cannot open a PDF from here.';
    await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
    return null;
  } catch { return 'The document could not be opened. Check your signal and try again.'; }
}
