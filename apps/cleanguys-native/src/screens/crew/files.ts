import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import { uploads } from '../../uploads';
import { crewApi } from './parts';

const shrink = async (a: { uri: string; width: number }): Promise<{ data: string; uri: string } | null> => {
  const m = await ImageManipulator.manipulateAsync(a.uri, a.width > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return m.base64 ? { data: m.base64, uri: m.uri } : null;
};

/** A photo from the camera (or the library), shrunk to 1600 px and read as base64 JPEG, with where the small copy is. Null when the person cancels; a string for words to show. */
export async function takePhoto(from: 'camera' | 'library'): Promise<{ data: string; uri: string } | { error: string } | null> {
  const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { error: from === 'camera' ? 'Camera is off for CleanGuys in your phone settings. Turn it on there, then try again.' : 'Photos are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (r.canceled || !r.assets[0]) return null;
  const m = await shrink(r.assets[0]);
  return m ?? { error: 'That photo could not be read. Take it again.' };
}

/** The same from the library, up to `max` at once: what could be read, and words when one could not. */
export async function takePhotos(max: number): Promise<{ data: string[]; uris: string[]; error?: string } | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { data: [], uris: [], error: 'Photos are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, allowsMultipleSelection: max > 1, selectionLimit: max });
  if (r.canceled || !r.assets.length) return null;
  const data: string[] = [], uris: string[] = []; let failed = 0;
  for (const a of r.assets.slice(0, max)) { const m = await shrink(a).catch(() => null); if (m) { data.push(m.data); uris.push(m.uri); } else failed++; }
  return { data, uris, ...(failed ? { error: failed === 1 ? 'One photo could not be read.' : `${failed} photos could not be read.` } : {}) };
}

/** Puts a PDF or photo file chosen from the phone in the queue. Answers words when it cannot, or null. */
export async function chooseFile(o: { group: string; sender: string; args: Record<string, string>; keep: boolean; maxMb: number }): Promise<string | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'application/pdf'], copyToCacheDirectory: true });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const type = a.mimeType ?? (/\.pdf$/i.test(a.name) ? 'application/pdf' : 'image/jpeg');
  return uploads.add({ group: o.group, sender: o.sender, args: o.args, keep: o.keep, shrink: false, name: a.name, file: { uri: a.uri, name: a.name, type, size: a.size || 1 }, limit: { bytes: o.maxMb * 1024 * 1024 } }) ? null : uploads.words.signIn;
}

/** A private photo of the company (a job photo, a document, the logo) as a data address the kit Photo can show. */
export function usePrivatePhoto(key: string | null): { uri: string | null; failed: boolean; pdf: boolean } {
  const [s, setS] = useState<{ uri: string | null; failed: boolean; pdf: boolean }>({ uri: null, failed: false, pdf: false });
  useEffect(() => {
    let live = true;
    if (!key) return;
    crewApi.file(key).then((r) => {
      if (!live) return;
      if (!r.ok) setS({ uri: null, failed: true, pdf: false });
      else setS({ uri: r.data.content_type.startsWith('image/') ? `data:${r.data.content_type};base64,${r.data.data}` : null, failed: false, pdf: r.data.content_type === 'application/pdf' });
    }).catch(() => live && setS({ uri: null, failed: true, pdf: false }));
    return () => { live = false; };
  }, [key]);
  return s;
}
