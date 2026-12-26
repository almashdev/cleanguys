export const RecordingPresets = { HIGH_QUALITY: {} };
export const requestRecordingPermissionsAsync = async () => ({ granted: !(window as any).noMic });
export const setAudioModeAsync = async () => undefined;
const rec = { uri: 'blob:x', prepareToRecordAsync: async () => undefined, record() {}, stop: async () => undefined };
export const useAudioRecorder = () => rec;
