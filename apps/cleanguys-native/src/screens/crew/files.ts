import { useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import { crewApi } from './parts';

/** A photo from the camera (or the library), shrunk to 1600 px and read as base64 JPEG. Null when the person cancels; a string for words to show. */
export async function takePhoto(from: 'camera' | 'library'): Promise<{ data: string } | { error: string } | null> {
  const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { error: from === 'camera' ? 'Camera is off for CleanGuys in your phone settings. Turn it on there, then try again.' : 'Photos are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  const m = await ImageManipulator.manipulateAsync(a.uri, a.width > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return m.base64 ? { data: m.base64 } : { error: 'That photo could not be read. Take it again.' };
}

/** A PDF or photo file chosen from the phone, as base64. Over about 3 MB it is refused with words (the server caps the same). */
export async function chooseFile(): Promise<{ data: string } | { error: string } | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['image/jpeg', 'image/png', 'application/pdf'], copyToCacheDirectory: true });
  if (r.canceled || !r.assets[0]) return null;
  const a = r.assets[0];
  if ((a.size ?? 0) > 3_000_000) return { error: 'Choose a smaller file. Over 3 MB: take a photo of the page instead.' };
  const blob = await (await fetch(a.uri)).blob();
  const data = await new Promise<string>((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1] ?? ''); f.onerror = () => rej(new Error('read')); f.readAsDataURL(blob); });
  return data ? { data } : { error: 'That file could not be read. Try again.' };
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
