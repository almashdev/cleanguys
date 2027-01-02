import { useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Pressy } from '@almash/kit/native-app/ui';
import { ChatTalk } from '@almash/kit/native-app/ChatTalk';
import { motion, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { CHAT_WORDS as W, chatTitle } from '@almash/kit/chat/visitor-state';
import { useVisitorChat } from '@almash/kit/chat/use-visitor-chat';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { extrasApi } from './api/extras';
import { chatToken, keepChatToken, visitorId } from './local';
import { api, apiBase, onRoleGone } from './session';
import { SHEET } from './ui/shape';
import { offerChat } from './top-bar';

// Live chat, the visitor's side: a button in the bar at the top (top-bar.ts) that opens a panel with the kit's talk. The conversation's
// secret stays on this phone. The same server (rules agent, the site's facts, a person for the rest) answers.
const x = extrasApi(api.call);
const post = async (body: Record<string, unknown>) => { const r = await x.chat(body); return r.ok ? r.data : null; };
const keep = { get: chatToken, set: keepChatToken };
// the talk of a client who signs out leaves this phone with them
onRoleGone(async (role) => { if (role === 'client' || role === null) await keepChatToken(null); });

export function ChatLauncher({ page, openPage }: { page: string; openPage: (path: string) => void }) {
  const { c, reduce } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  const chat = useVisitorChat({ post, keep, vid: visitorId, page: () => page, open, active });

  useEffect(() => { const sub = AppState.addEventListener('change', (a) => setActive(a === 'active')); return () => sub.remove(); }, []);
  useEffect(() => { offerChat(W.open, chat.unread, () => setOpen(true)); }, [chat.unread]);
  useEffect(() => () => offerChat(null, 0, () => {}), []);
  useEffect(() => {
    if (!open) return;
    if (reduce) { pop.setValue(1); return; }
    pop.setValue(0); Animated.timing(pop, { toValue: 1, duration: motion.t3, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start();
  }, [open, reduce, pop]);

  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top + space.m, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <Pressable accessibilityLabel={W.close} style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <Animated.View accessibilityViewIsModal style={{ flex: 1, maxHeight: 820, width: '100%', maxWidth: SHEET, alignSelf: 'center', overflow: 'hidden', backgroundColor: c.bg, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer, opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [32, 0] }) }] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, borderBottomWidth: 1, borderColor: c.line }}>
            <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700', flex: 1, paddingVertical: space.m }}>{chatTitle('CleanGuys', chat.agent)}</Text>
            <Pressy label={W.close} onPress={() => setOpen(false)}><Text style={{ color: c.ink, fontSize: type.h2, paddingHorizontal: space.m }}>×</Text></Pressy>
          </View>
          <ChatTalk chat={chat} site={apiBase} onOpen={(to) => { setOpen(false); openPage(to); }} />
        </Animated.View>
      </View>
    </Modal>
  );
}
