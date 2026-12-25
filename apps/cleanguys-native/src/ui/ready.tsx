import { View } from 'react-native';
import { readyState, type ReadyLine } from '@almash/kit/ready/model';
import { Button, Card, H2, Note, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';

/** Good to go, or Not yet with what is missing (the site's GoodToGo). `open` gives what a line's button does here, or null
 *  when the place is on this screen. */
export function Ready({ lines, what, open }: { lines: ReadyLine[]; what: string; open: (href: string) => (() => void) | null }) {
  const s = readyState(lines, what);
  const line = (l: ReadyLine) => {
    const go = l.href && !l.who ? open(l.href) : null;
    return (
      <View key={l.key} style={{ gap: space.xs }}>
        <P>{l.label}</P>{l.hint ? <P quiet>{l.hint}</P> : null}{l.who ? <P quiet>Waiting for {l.who}</P> : null}
        {go ? <Button kind="quiet" title={l.act ?? 'Open'} label={`${l.act ?? 'Open'}: ${l.label}`} onPress={go} /> : null}
      </View>);
  };
  return (
    <Card>
      <H2>{s.title}</H2><Note kind={s.good ? 'ok' : 'warn'}>{s.line}</Note>
      {s.missing.map(line)}
      {s.extra.length ? <><P>Good to do too</P>{s.extra.map(line)}</> : null}
      {s.done.length ? <P quiet>Done: {s.done.map((l) => l.label).join(', ')}</P> : null}
    </Card>
  );
}
