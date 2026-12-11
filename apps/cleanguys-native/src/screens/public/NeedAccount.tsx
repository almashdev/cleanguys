import { Button, Empty } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { useGo } from '../../nav';
import type { ScreenProps } from '../../slice';

// A link to a sign-in or account page whose screen this phone does not have open: the Account tab is where a person signs in.
export function NeedAccount(_: ScreenProps) {
  const go = useGo();
  return <Screen><Empty title="Sign in from the Account tab" body="Open the Account tab at the bottom of the home screen to sign in or to see your account." /><Button title="Go to the home page" onPress={() => go('Home')} /></Screen>;
}
