// Web preview only (metro.config.js): the browser's storage in place of the Keychain. Never in a phone build.
export type SecureStoreOptions = { keychainAccessible?: number };
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1;
export const getItemAsync = async (k: string, _o?: SecureStoreOptions) => localStorage.getItem(k);
export const setItemAsync = async (k: string, v: string, _o?: SecureStoreOptions) => localStorage.setItem(k, v);
export const deleteItemAsync = async (k: string, _o?: SecureStoreOptions) => localStorage.removeItem(k);
