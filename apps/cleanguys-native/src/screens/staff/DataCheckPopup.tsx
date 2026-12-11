import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Button, Card, H2, Note, P, Reveal } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';

// The site's data check pop-up (features/checks/DataCheckPopup): names exactly what looks wrong on a record and how to
// fix it. A blocking issue cannot be put off; a warning can be closed for now.
export interface Issue { key: string; severity: string; label: string; message: string; fix: string }
export function DataChecks({ issues, who, children }: { issues: Issue[]; who: string; children?: ReactNode }) {
  const blocking = issues.some((i) => i.severity === 'blocking');
  const [open, setOpen] = useState(true);
  if (!issues.length) return null;
  if (!open) return <Button kind="quiet" title={`${issues.length} ${issues.length === 1 ? 'detail' : 'details'} to check on ${who}`} onPress={() => setOpen(true)} />;
  return (
    <Reveal>
      <Card>
        <H2>{`${blocking ? 'Fix before going on' : 'Please check'}: ${who}`}</H2>
        {issues.map((i) => <View key={i.key} style={{ gap: space.xs }}><Note kind={i.severity === 'blocking' ? 'bad' : 'warn'}>{i.severity === 'blocking' ? 'Must fix: ' : ''}{i.message}</Note><P quiet>{i.fix}</P></View>)}
        {children}
        {!blocking ? <Button kind="quiet" title="Close for now" onPress={() => setOpen(false)} /> : null}
      </Card>
    </Reveal>
  );
}
