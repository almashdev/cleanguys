/** Why the person is back on the sign-in page (?link= from /auth/callback). */
export const linkNotice = (link: string | undefined): string | undefined =>
  link ? 'That link did not sign you in. It was used, it is too old, or it was opened in another browser. Ask for a new one and open it on this device.' : undefined;
