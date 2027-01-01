import { Button, Note, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { stillIn, type AuthMethod } from '../../slice';
import { CodeSignIn } from '../partners/CodeSignIn';
import { fleet, useFleetCopy } from './data';
import { visitorId } from '../../local';

/** /fleet/login: the crew portal sign-in. The site emails a sign-in link; the app emails a one-use code that is typed here. */
function FleetSignInScreen({ onDone }: { onDone: () => void }) {
  const { copy, err, retry } = useFleetCopy();
  if (!copy) return <Screen>{err ? <><Note kind="warn">{err}</Note><Button kind="quiet" title="Try again" onPress={retry} /></> : <Skeleton lines={4} />}</Screen>;
  return <CodeSignIn role="fleet" title={copy.copy.portal} blurb={copy.copy.signInBlurb} emailLabel={copy.copy.emailLabel} placeholder={copy.copy.emailPlaceholder} begin={fleet.begin} finish={async (code) => fleet.finish(code, await visitorId())} onDone={onDone} />;
}
export const FleetSignIn = FleetSignInScreen;
export const fleetAuth: AuthMethod = { role: 'fleet', label: 'Fleet portal', blurb: 'Crew companies: dashboard, jobs, earnings and account.', Component: FleetSignInScreen, probe: async () => stillIn(await fleet.home()) };
