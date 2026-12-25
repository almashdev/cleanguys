import { H1, Button } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { useOpen } from '../staff/parts';

// The site's /staff/no-access: the page a role without the page lands on.
export function StaffNoAccess() {
  const open = useOpen(); const home = open('/staff');
  return (
    <Screen>
      <H1>This page is for Admins</H1>
      <Empty title="Your role does not include this page." body="Go back to your overview, or ask an Admin if you need it." />
      {home ? <Button title="Your overview" onPress={home} /> : null}
    </Screen>
  );
}
