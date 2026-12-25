// Web preview only (metro.config.js): no Firebase in the browser.
export const getMessaging = () => ({});
export const getToken = async (_m: unknown) => 'web-preview';
export const onTokenRefresh = (_m: unknown, _f: unknown) => () => {};
export const registerDeviceForRemoteMessages = async (_m: unknown) => {};
export const onNotificationOpenedApp = (_m: unknown, _f: unknown) => () => {};
export const getInitialNotification = async (_m: unknown) => null;
export const setBackgroundMessageHandler = (_m: unknown, _f: unknown) => {};
