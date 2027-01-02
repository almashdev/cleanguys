import { useEffect } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { dayClockTo } from '@almash/kit/time';
import { space, useTheme } from '@almash/kit/native-app/theme';
import { Button, Note } from '@almash/kit/native-app/ui';
import { stopLook, type Look } from './session';

/** Whose account an Admin is looking at, until when, and the way out. It ends by itself when its time is over. */
export function LookBanner({ look }: { look: Look }) {
  const { c } = useTheme();
  useEffect(() => { const t = setTimeout(() => { void stopLook(); }, Math.max(0, Date.parse(look.ends_at) - Date.now())); return () => clearTimeout(t); }, [look]);
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ backgroundColor: c.card, padding: space.m, gap: space.s }}>
      <Note kind="warn">{`You are looking at ${look.name}'s account. You see what they see. Nothing can be changed. It ends by itself ${dayClockTo(look.ends_at)}.`}</Note>
      <Button kind="quiet" title="Stop looking" onPress={() => { void stopLook(); }} />
    </SafeAreaView>);
}
