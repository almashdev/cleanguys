import { createContext, useContext, type ReactNode } from 'react';
import { View } from 'react-native';
import { radius, useTheme } from '@almash/kit/native-app/theme';

/** The place beside a list where its rows open (ui/split.tsx). Null where there is none: a row opens over the screen. */
export const Pane = createContext<{ /** The id of the open row. */ on: string | null; /** False: not here, open it over the screen. */ open: (screen: string, params: Record<string, string>) => boolean } | null>(null);
/** A row's card, with a line round it while its page is open beside the list. */
export function Picked({ id, children }: { id: string; children: ReactNode }) {
  const { c } = useTheme(); const on = useContext(Pane)?.on === id;
  return <View style={{ margin: -2, borderWidth: 2, borderRadius: radius.outer + 2, borderColor: on ? c.ink : 'transparent' }}>{children}</View>;
}
