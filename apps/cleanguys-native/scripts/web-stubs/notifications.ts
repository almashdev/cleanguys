// Web preview only (metro.config.js): alerts are off, as on a phone where the person has not allowed them.
export const setNotificationHandler = (_h: unknown) => {};
export const getPermissionsAsync = async () => ({ granted: false });
export const requestPermissionsAsync = async () => ({ granted: false });
export const setBadgeCountAsync = async (_n: number) => true;
export const addNotificationResponseReceivedListener = (_f: unknown) => ({ remove() {} });
export const getLastNotificationResponse = () => null;
export const clearLastNotificationResponse = () => {};
