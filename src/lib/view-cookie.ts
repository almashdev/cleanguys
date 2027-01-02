/** The cookie that holds the key of an Admin's look at an account (src/server/view-as.ts). The proxy reads only that it is there. */
export const VIEW_COOKIE = (secure: boolean) => (secure ? '__Host-cg_view' : 'cg_view');
