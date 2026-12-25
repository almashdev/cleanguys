import { Icon } from './ui/icons';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScrollRef } from './rn-types';
import { ActivityIndicator, Animated, AppState, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Field, Note, P, Pressy } from '@almash/kit/native-app/ui';
import { motion, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CHAT, POLL_CLOSED_MS, POLL_OPEN_MS, askContact, chatTitle, contactBody, emptyChat, extrasApi, mergeChat, shownMessages, validChatToken, type ChatState, type Poll } from './api/extras';
import { chatToken, keepChatToken, visitorId } from './local';
import { api } from './session';
import { SHEET } from './ui/shape';

// Live chat, the visitor's side, as the website's chat bubble (kit ChatWidget): a button in the corner, a panel with the
// conversation, "Talk to a person" and a way to leave a phone or email. The conversation's secret stays on this phone;
// it reads new messages every 4 seconds while the panel is open and every 15 seconds while it is closed, and not at all
// while the app is in the background. The same server (rules agent, the site's facts, a person for the rest) answers.
const x = extrasApi(api.call);

export function ChatLauncher({ page, bottom }: { page: string; bottom: number }) {
  const { c, reduce } = useTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<ChatState>(emptyChat());
  const sRef = useRef(s); sRef.current = s;
  const openRef = useRef(open); openRef.current = open;
  const [text, setText] = useState(''); const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const log = useRef<ScrollRef>(null); const typed = useRef(0);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const pop = useRef(new Animated.Value(reduce ? 1 : 0)).current;

  const merge = useCallback((p: Poll) => {
    setS((cur) => { const n = mergeChat(cur, p, openRef.current); if (!n.token && cur.token) keepChatToken(null); return n; });
  }, []);
  useEffect(() => { chatToken().then((t) => { if (validChatToken(t)) setS((cur) => ({ ...cur, token: t })); }); }, []);
  useEffect(() => { const sub = AppState.addEventListener('change', (a) => setActive(a === 'active')); return () => sub.remove(); }, []);
  useEffect(() => { if (open) setS((cur) => ({ ...cur, unread: 0 })); }, [open]);
  useEffect(() => {
    if (!open) return;
    if (reduce) { pop.setValue(1); return; }
    pop.setValue(0); Animated.timing(pop, { toValue: 1, duration: motion.t3, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start();
  }, [open, reduce, pop]);

  // read new messages every few seconds while a conversation exists
  const token = s.token;
  useEffect(() => {
    if (!token || !active) return;
    let stop = false;
    const tick = async () => { const r = await x.chat({ action: 'poll', token, after: sRef.current.last }).catch(() => null); if (!stop && r?.ok) merge(r.data); };
    void tick();
    const t = setInterval(tick, open ? POLL_OPEN_MS : POLL_CLOSED_MS);
    return () => { stop = true; clearInterval(t); };
  }, [token, open, active, merge]);
  useEffect(() => { log.current?.scrollToEnd({ animated: !reduce }); }, [s.msgs.length, s.typing, reduce]);

  const ensure = async (): Promise<string | null> => {
    if (sRef.current.token) return sRef.current.token;
    const r = await x.chat({ action: 'open', vid: await visitorId(), page, greet: true }).catch(() => null);
    const p = r?.ok ? r.data : null;
    if (!p?.ok || !validChatToken(p.token)) { setError(CHAT.unavailable); return null; }
    await keepChatToken(p.token); setS((cur) => ({ ...cur, token: p.token! })); merge(p);
    return p.token;
  };
  const post = async (body: Record<string, unknown>): Promise<Poll | null> => { const r = await x.chat(body).catch(() => null); return r?.ok ? r.data : null; };

  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setError('');
    const tok = await ensure();
    if (!tok) { setBusy(false); return; }
    setS((cur) => ({ ...cur, msgs: [...cur.msgs, { id: -Date.now(), sender: 'visitor', body: t }] }));
    setText('');
    const p = await post({ action: 'send', token: tok, text: t, after: sRef.current.last });
    if (p) merge(p); else { setError(CHAT.notSent); setText(t); }
    setBusy(false);
  };
  const person = async () => { const tok = await ensure(); if (tok) { const p = await post({ action: 'person', token: tok, after: sRef.current.last }); if (p) merge(p); } };
  const leave = async () => {
    const v = contact.trim(); if (!v || !s.token) return;
    const p = await post({ action: 'contact', token: s.token, ...contactBody(v) });
    if (p?.ok) { setS((cur) => ({ ...cur, hasContact: true })); setContact(''); } else setError(CHAT.badContact);
  };
  const typing = (t: string) => {
    setText(t);
    if (s.token && Date.now() - typed.current > 2500) { typed.current = Date.now(); void post({ action: 'typing', token: s.token }); }
  };

  return (
    <>
      {open ? null : (
        <View pointerEvents="box-none" style={{ position: 'absolute', right: insets.right + space.l, bottom }}>
          <Pressy label={s.unread ? `${CHAT.launch}, ${s.unread} new` : CHAT.launch} onPress={() => setOpen(true)}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 } }}>
              <Icon name="chat" color={c.onInk} />
              {s.unread > 0 ? <View style={{ position: 'absolute', top: -4, right: -4, minWidth: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: c.ink, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 }}><Text style={{ color: c.ink, fontSize: type.small, fontWeight: '700' }}>{s.unread}</Text></View> : null}
            </View>
          </Pressy>
        </View>
      )}
      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: 'rgba(0,0,0,0.4)' }}>
          <Pressable accessibilityLabel={CHAT.close} style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
          <Animated.View accessibilityViewIsModal style={{ height: '78%', width: '100%', maxWidth: SHEET, alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer, paddingBottom: Math.max(insets.bottom, space.m), opacity: pop, transform: [{ translateY: pop.interpolate({ inputRange: [0, 1], outputRange: [32, 0] }) }] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.l, borderBottomWidth: 1, borderColor: c.line }}>
              <Text accessibilityRole="header" style={{ color: c.text, fontSize: type.h3, fontWeight: '700', flex: 1, paddingVertical: space.m }}>{chatTitle(s.agent)}</Text>
              <Pressy label={CHAT.close} onPress={() => setOpen(false)}><Text style={{ color: c.ink, fontSize: type.h2, paddingHorizontal: space.m }}>×</Text></Pressy>
            </View>
            <ScrollView ref={log} style={{ flex: 1 }} contentContainerStyle={{ padding: space.l, gap: space.s }} accessibilityLiveRegion="polite" keyboardShouldPersistTaps="handled">
              {shownMessages(s.msgs).map((m) => (
                <View key={m.id} style={{ alignSelf: m.sender === 'visitor' ? 'flex-end' : 'flex-start', maxWidth: '85%', backgroundColor: m.sender === 'visitor' ? c.ink : c.surface, borderRadius: radius.inner, paddingHorizontal: space.m, paddingVertical: space.s }}>
                  <Text style={{ color: m.sender === 'visitor' ? c.onInk : c.text, fontSize: type.body, lineHeight: 22 }}>{m.body}</Text>
                </View>
              ))}
              {s.typing ? <View accessibilityLabel="Typing" style={{ alignSelf: 'flex-start', backgroundColor: c.surface, borderRadius: radius.inner, paddingHorizontal: space.m, paddingVertical: space.s }}><ActivityIndicator color={c.ink} size="small" /></View> : null}
              {s.status === 'waiting' ? <P quiet>{CHAT.waiting}</P> : null}
              {s.status === 'closed' ? <P quiet>{CHAT.closed}</P> : null}
            </ScrollView>
            <View style={{ paddingHorizontal: space.l, gap: space.s }}>
              {askContact(s) ? (
                <View style={{ gap: space.xs }}>
                  <Field label={CHAT.contactLabel} value={contact} onChangeText={setContact} autoComplete="email" autoCapitalize="none" keyboardType="email-address" />
                  <Button kind="quiet" title={CHAT.save} onPress={leave} disabled={!contact.trim()} />
                </View>
              ) : null}
              {error ? <Note kind="bad">{error}</Note> : null}
              <Field label={CHAT.placeholder} value={text} onChangeText={typing} multiline maxLength={2000} placeholder={CHAT.placeholder} />
              <View style={{ gap: space.s }}>
                {s.status === 'ai' ? <Button kind="quiet" title={CHAT.person} onPress={person} /> : null}
                <Button title={CHAT.send} onPress={send} busy={busy} disabled={!text.trim()} />
              </View>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}
