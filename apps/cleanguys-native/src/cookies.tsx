import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { Button, Pressy } from '@almash/kit/native-app/ui';
import { P } from '@almash/kit/native-app/ui';
import { motion, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { Text } from 'react-native';
import { COOKIE_COPY } from './cookie-copy';
import { cookieChoice, keepCookieChoice, visitorId, type CookieChoice } from './local';
import { unsent } from './unsent';
import { extrasApi } from './api/extras';
import { api } from './session';
import { READ } from './ui/shape';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// The cookie notice, as the website's (essential by default, analytics only on Accept): shown on the first open, the choice
// is kept on the phone and sent to the same server function, and Settings can ask for it again (`reopenCookies`).
const x = extrasApi(api.call);
const listeners = new Set<() => void>();
/** Settings' "Cookie settings" link: shows the notice again. */
export const reopenCookies = () => listeners.forEach((f) => f());

export function CookieNotice({ onPrivacy }: { onPrivacy: () => void }) {
  const { c, reduce } = useTheme(); const e = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const rise = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    cookieChoice().then((v) => { if (v === null) setOpen(true); });
    const f = () => setOpen(true); listeners.add(f);
    return () => { listeners.delete(f); };
  }, []);
  useEffect(() => {
    if (!open) return;
    if (reduce) { rise.setValue(1); return; }
    rise.setValue(0); Animated.timing(rise, { toValue: 1, duration: motion.t3, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start();
  }, [open, reduce, rise]);
  const choose = useCallback(async (v: CookieChoice) => {
    setOpen(false); await keepCookieChoice(v);
    if (v === 'essential') void unsent.forget();   // what was typed and not sent is dropped, as on the site
    // the same server function the site keeps its count in; a phone that is offline just keeps the choice here
    x.cookieChoice(await visitorId(), v).catch(() => undefined);
  }, []);
  if (!open) return null;
  return (
    <Animated.View accessibilityRole="summary" accessibilityLabel={COOKIE_COPY.label} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }], backgroundColor: c.card, borderTopWidth: 1, borderColor: c.line, paddingTop: space.l, paddingBottom: space.l + e.bottom, paddingLeft: space.l + e.left, paddingRight: space.l + e.right, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer }}>
      <View style={{ width: '100%', maxWidth: READ, alignSelf: 'center', gap: space.m }}>
      <P>{COOKIE_COPY.text}</P>
      <Pressy label={COOKIE_COPY.privacy} role="link" onPress={onPrivacy}><Text style={{ color: c.ink, fontSize: type.body, textDecorationLine: 'underline' }}>{COOKIE_COPY.privacy}</Text></Pressy>
      <View style={{ gap: space.s }}>
        <Button kind="quiet" title={COOKIE_COPY.essential} onPress={() => choose('essential')} />
        <Button title={COOKIE_COPY.accept} onPress={() => choose('analytics')} />
      </View>
      </View>
    </Animated.View>
  );
}
