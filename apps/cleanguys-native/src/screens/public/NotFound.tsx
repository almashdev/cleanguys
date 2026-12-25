import { Button } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { useGo } from '../../nav';

// A partner address that is not one of its pages (the site's /wl/missing answers 404).
export function NotFound() {
  const go = useGo();
  return <Screen><Empty title="Page not found" body="That page does not exist or has moved." /><Button title="Go to the home page" onPress={() => go('Home')} /></Screen>;
}
