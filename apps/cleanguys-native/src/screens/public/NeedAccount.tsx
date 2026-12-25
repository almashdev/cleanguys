import { Button } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { useGo } from '../../nav';
import type { ScreenProps } from '../../slice';

// A link to a sign-in or account page whose screen this phone does not have open.
export function NeedAccount(_: ScreenProps) {
  const go = useGo();
  return <Screen><Empty title="Sign in to see this" body="This page belongs to an account. Sign in and it opens." /><Button title="Sign in" onPress={() => go('Account')} /><Button kind="quiet" title="Go to the home page" onPress={() => go('Home')} /></Screen>;
}
