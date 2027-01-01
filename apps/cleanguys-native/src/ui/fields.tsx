import { useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { fit } from '@almash/kit/select/match';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, H2, Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { IconName } from '../menu';
import { Icon } from './icons';
import { SHEET } from './shape';
import { WEEKDAYS, clock, dayTitle, monthTitle, monthWeeks, shiftMonth, times, torontoToday } from './month';

// The app's pickers: a field that looks like the text fields beside it and opens a sheet from the bottom. A long list
// scrolls and can be searched, a date is a calendar, a time is a list. Nobody types 2026-12-04.

/** A bottom sheet whose content scrolls and stays above the phone's home bar. */
export function ScrollSheet({ open, onClose, title, close = 'Close', search, gap, children }: { open: boolean; onClose: () => void; title: string; /** The words on its last button. */ close?: string; search?: { value: string; onChange: (q: string) => void }; /** The room between its parts. */ gap?: number; children: ReactNode }) {
  const { c, reduce } = useTheme(); const insets = useSafeAreaInsets(); const win = useWindowDimensions();
  // a drag inside the sheet stays there: without this the list behind it would take it for a pull
  const [hold] = useState(() => PanResponder.create({ onMoveShouldSetPanResponder: (_e, g) => g.dy > 8 }));
  return (
    // style-allow: it only slides when Reduce Motion is off, as the test in the value says
    <Modal visible={open} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <View {...hold.panHandlers} style={{ flex: 1, justifyContent: 'flex-end', paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right, backgroundColor: 'rgba(0,0,0,0.4)' }}>
      <Pressable accessibilityLabel="Close" accessibilityRole="button" style={{ flex: 1, minHeight: HIT }} onPress={onClose} />
      <View accessibilityViewIsModal style={{ maxHeight: win.height * 0.85, width: '100%', maxWidth: SHEET, alignSelf: 'center', backgroundColor: c.card, borderTopLeftRadius: radius.outer, borderTopRightRadius: radius.outer, paddingTop: space.l, paddingBottom: Math.max(insets.bottom, space.m) }}>
        <View style={{ paddingHorizontal: space.l, gap: space.m, paddingBottom: space.s }}>
          <H2>{title}</H2>
          {search ? <TextInput value={search.value} onChangeText={search.onChange} placeholder="Search" placeholderTextColor={c.text2} accessibilityLabel={`Search ${title}`} autoCapitalize="none" autoCorrect={false} returnKeyType="search"
            style={{ minHeight: HIT, fontSize: type.input, paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, color: c.text }} /> : null}
        </View>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: space.l, paddingBottom: space.s, gap }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>{children}</ScrollView>
        <View style={{ paddingHorizontal: space.l, paddingTop: space.s }}><Button title={close} kind="quiet" onPress={onClose} /></View>
      </View>
      </View>
    </Modal>
  );
}

/** The closed state of a picker: a label over a box with the chosen words and a sign that it opens. */
export function PickBox({ label, words, empty, icon = 'down', onPress }: { label: string; words: string | null; empty: string; icon?: IconName; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{label}</Text>
      <Pressy label={`${label}: ${words ?? empty}`} onPress={onPress}>
        <View style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card }}>
          <Text numberOfLines={2} style={{ flex: 1, fontSize: type.body, color: words ? c.text : c.text2 }}>{words ?? empty}</Text>
          <Icon name={icon} size={20} color={c.text2} />
        </View>
      </Pressy>
    </View>
  );
}

/** One choice of a list, each [value, words]. More than five choices can be searched. */
export function PickField({ label, value, options, onChange, empty = 'Choose' }: { label: string; value: string; options: ReadonlyArray<readonly [string, string]>; onChange: (v: string) => void; empty?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false); const [q, setQ] = useState('');
  const close = () => { setOpen(false); setQ(''); };
  const shown = fit(options, q, ([, l]) => l);
  return (
    <>
      <PickBox label={label} words={options.find(([v]) => v === value)?.[1] ?? null} empty={empty} onPress={() => setOpen(true)} />
      <ScrollSheet open={open} onClose={close} title={label} search={options.length > 5 ? { value: q, onChange: setQ } : undefined}>
        {shown.map(([v, l]) => (
          <Pressy key={v} label={v === value ? `${l}, chosen` : l} onPress={() => { onChange(v); close(); }}>
            <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderBottomWidth: 1, borderColor: c.line }}>
              <Text style={{ flex: 1, fontSize: type.body, color: c.text, fontWeight: v === value ? '700' : '400' }}>{l}</Text>
              {v === value ? <Icon name="check" size={20} /> : null}
            </View>
          </Pressy>
        ))}
        {shown.length ? null : <Text style={{ fontSize: type.body, color: c.text2, paddingVertical: space.l }}>{options.length ? 'Nothing matches.' : 'Nothing to choose from yet.'}</Text>}
      </ScrollSheet>
    </>
  );
}

function Arrow({ name, word, off, onPress }: { name: IconName; word: string; off?: boolean; onPress: () => void }) {
  return <Pressy label={word} disabled={off} onPress={onPress}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.3 : 1 }}><Icon name={name} /></View></Pressy>;
}
/** A day, kept as 2026-12-04 and chosen on a calendar. `min` is the first day that can be chosen; `optional` adds a way to clear it, `far` a step of a whole year. */
export function DateField({ label, value, onChange, min, optional, far, empty = 'Choose a day' }: { label: string; value: string; onChange: (v: string) => void; min?: string; optional?: boolean; far?: boolean; empty?: string }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(false); const today = torontoToday();
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const [month, setMonth] = useState('');
  const m = month || (ok ? value : min && min > today ? min : today).slice(0, 7);
  const show = () => { setMonth(''); setOpen(true); };
  const early = min ? m <= min.slice(0, 7) : false;
  return (
    <>
      <PickBox label={label} words={ok ? dayTitle(value) : null} empty={empty} icon="calendar" onPress={show} />
      <ScrollSheet open={open} onClose={() => setOpen(false)} title={label}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Arrow name="back" word="Month before" off={early} onPress={() => setMonth(shiftMonth(m, -1))} />
          <Text accessibilityLiveRegion="polite" style={{ fontSize: type.body, fontWeight: '700', color: c.text }}>{monthTitle(m)}</Text>
          <Arrow name="next" word="Next month" onPress={() => setMonth(shiftMonth(m, 1))} />
        </View>
        <View style={{ flexDirection: 'row' }}>{WEEKDAYS.map((d) => <Text key={d} style={{ flex: 1, textAlign: 'center', fontSize: type.small, color: c.text2 }}>{d}</Text>)}</View>
        {monthWeeks(m).map((w, n) => (
          <View key={n} style={{ flexDirection: 'row' }}>
            {w.map((d, k) => {
              if (!d) return <View key={k} style={{ flex: 1, height: HIT }} />;
              const off = Boolean(min && d < min); const on = d === value;
              return (
                <View key={k} style={{ flex: 1, alignItems: 'center' }}>
                  <Pressable accessibilityRole="button" accessibilityLabel={dayTitle(d)} accessibilityState={{ selected: on, disabled: off }} disabled={off} onPress={() => { onChange(d); setOpen(false); }}
                    style={{ width: '100%', maxWidth: 52, height: HIT, borderRadius: radius.inner, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.ink : 'transparent', borderWidth: d === today && !on ? 1 : 0, borderColor: c.ink }}>
                    <Text style={{ fontSize: type.body, fontWeight: on ? '700' : '500', color: on ? c.onInk : off ? c.text2 : c.text, opacity: off ? 0.45 : 1 }}>{String(Number(d.slice(8)))}</Text>
                  </Pressable>
                </View>
              );
            })}
          </View>
        ))}
        {far ? <Button kind="quiet" title="A year later" onPress={() => setMonth(shiftMonth(m, 12))} /> : null}
        {optional && value ? <Button kind="quiet" title="No day" onPress={() => { onChange(''); setOpen(false); }} /> : null}
      </ScrollSheet>
    </>
  );
}

/** A time of day, kept as 13:15 and chosen from the quarter hours. */
export function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return <PickField label={label} value={value} options={times(value)} onChange={onChange} empty={value ? clock(value) : 'Choose a time'} />;
}
