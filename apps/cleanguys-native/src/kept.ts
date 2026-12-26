// The pages that open with no signal once they were opened before (REQ-112, kit native-app/saved). Pure, for the test.
// Never here: money, papers, chat, sign-in and links with a key in them, the investor pages and every staff and Admin page
// (other people's details).
export const KEEP: RegExp[] = [
  /^\/me$/,
  // a client's own jobs
  /^\/(jobs|client\/jobs)\/[^/?]+$/, /^\/client\/(account|guide|quote-options)$/,
  // a crew's day: the jobs with their address, checklist and notes
  /^\/crew\/(home|dashboard|calendar|guide|jobs|jobs-page)(\?|$)/, /^\/crew\/(jobs|job-page)\/[^/?]+$/,
  /^\/fleet\/(home|copy|jobs|jobs\/[^/?]+)(\?|$)/
];
/** Private links stay off the phone, and how to get in: it may hold a door or alarm code in any words. */
export const STRIP = /^(access_notes|tip_token|ics_token|ics_url)$/;
