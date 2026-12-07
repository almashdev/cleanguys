import * as ImagePicker from 'expo-image-picker';

/** A picture from the camera or the library as base64 JPEG (kept small: the server takes about 6 MB), or why there is none. */
export async function pickImage(from: 'camera' | 'library'): Promise<{ ok: true; base64: string } | { ok: false; message: string }> {
  const perm = from === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return { ok: false, message: from === 'camera' ? 'Camera is off for CleanGuys in your phone settings. Turn it on there, then try again.' : 'Photos are off for CleanGuys in your phone settings. Turn them on there, then try again.' };
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.5, base64: true, exif: false, allowsEditing: false };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled) return { ok: false, message: '' };
  const b = r.assets[0]?.base64;
  return b ? { ok: true, base64: b } : { ok: false, message: 'That picture could not be read. Try another.' };
}
