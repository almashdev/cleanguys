import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { Button, Note } from '@almash/kit/native-app/ui';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';

/** A link of one's own: press and hold to copy it, or the phone's share sheet. */
export function ShareLink({ url, text }: { url: string; text?: string }) {
  const { c } = useTheme(); const [bad, setBad] = useState(false);
  const share = async () => { setBad(false); try { await Share.share({ message: text ? `${text} ${url}` : url }); } catch { setBad(true); } };
  return (
    <View style={{ gap: space.s }}>
      <View style={{ padding: space.m, borderRadius: radius.inner, backgroundColor: c.surface }}><Text selectable style={{ fontSize: type.small, color: c.text }}>{url}</Text></View>
      <Button title="Share" onPress={share} />
      {bad ? <Note kind="warn">Press and hold the link to copy it.</Note> : null}
    </View>
  );
}
