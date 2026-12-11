import { api } from '../../session';
import { investorApi } from '../../api/investor';

/** The investor API on the app's one client. */
export const investor = investorApi(api.call);
