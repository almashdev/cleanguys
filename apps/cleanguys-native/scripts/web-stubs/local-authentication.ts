// Web preview only (metro.config.js): a phone without Face ID or a fingerprint set up.
export const hasHardwareAsync = async () => false;
export const isEnrolledAsync = async () => false;
export const authenticateAsync = async (_o?: unknown) => ({ success: true });
