import type { ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Badge, H2, Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { IconName } from '../menu';
import { Icon } from './icons';

export type Tone = 'accent' | 'ok' | 'warn' | 'bad';
/** Nothing to show yet: a short title, or a sentence set as text, centred in its space. */
export function Empty({ title, body }: { title: string; body?: string }) {
  const { c } = useTheme(); const short = title.length <= 32;
  return (
    <View style={{ paddingVertical: space.xl, paddingHorizontal: space.m, gap: space.s, alignItems: 'center' }}>
      {short ? <H2>{title.replace(/\.$/, '')}</H2> : <Text style={{ fontSize: type.body, lineHeight: 22, textAlign: 'center', color: c.text2 }}>{title}</Text>}
      {body ? <Text style={{ fontSize: type.body, lineHeight: 22, textAlign: 'center', color: c.text2 }}>{body}</Text> : null}
    </View>
  );
}
/** A line that opens something: an icon, the words, a status and a chevron. The whole line is the target. */
export function LinkRow({ title, detail, trailing, status, tone = 'accent', icon, onPress }: { title: string; detail?: string; trailing?: string; status?: string; tone?: Tone; icon?: IconName; onPress?: () => void }) {
  const { c } = useTheme();
  const body = (
    <View style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.xs }}>
      {icon ? <View style={{ width: 36, height: 36, borderRadius: radius.inner, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={20} /></View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ color: c.text, fontSize: type.body, fontWeight: '600' }}>{title}</Text>
        {detail ? <Text numberOfLines={3} style={{ color: c.text2, fontSize: type.small, lineHeight: 18 }}>{detail}</Text> : null}
        {status ? <View style={{ paddingTop: 2 }}><Badge kind={tone}>{status}</Badge></View> : null}
      </View>
      {trailing ? <Text style={{ maxWidth: '40%', textAlign: 'right', color: c.text2, fontSize: type.small }}>{trailing}</Text> : null}
      {onPress ? <Icon name="next" size={18} color={c.text2} /> : null}
    </View>
  );
  return onPress ? <Pressy onPress={onPress} role="link" label={[title, detail, status, trailing].filter(Boolean).join(', ')}>{body}</Pressy> : body;
}
/** Lines with a thin rule between them, inside a card. */
export function Lined({ children }: { children: ReactNode[] }) {
  const { c } = useTheme();
  return <View>{children.filter(Boolean).map((x, i) => <View key={i} style={i ? { borderTopWidth: 1, borderColor: c.line } : undefined}>{x}</View>)}</View>;
}
