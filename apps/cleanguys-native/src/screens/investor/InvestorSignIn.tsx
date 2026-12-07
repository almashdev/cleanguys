import type { AuthMethod } from '../../slice';
import { CodeSignIn } from '../partners/CodeSignIn';
import { investor } from './data';

/** /investor/sign-in: the site emails a one-time link; the app emails a one-time code that is typed here. */
function InvestorSignInScreen({ onDone }: { onDone: () => void }) {
  return <CodeSignIn role="investor" title="CleanGuys investor portal" blurb="No password: each sign-in is a one-time code sent to the address on your invitation." emailLabel="Email address" begin={investor.begin} finish={investor.finish} onDone={onDone} />;
}
export const InvestorSignIn = InvestorSignInScreen;
export const investorAuth: AuthMethod = { role: 'investor', label: 'Investor portal', blurb: 'Documents and what each release added.', Component: InvestorSignInScreen, probe: async () => { const r = await investor.me(); return r.ok || r.code !== 'auth'; } };
