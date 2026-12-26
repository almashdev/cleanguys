import { useContext } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Pane } from './ui/pane';

/** Open a detail screen by its name (a slice's `screens` key): `const go = useGo(); go('Job', { id })`. From a list with its
 *  page beside it, the row opens there. */
export function useGo() {
  const nav = useNavigation<{ navigate: (name: 'Page', p: { screen: string; params: Record<string, string> }) => void }>(); const pane = useContext(Pane);
  return (screen: string, params: Record<string, string> = {}) => {
    // a page kept for no signal holds no private link (src/kept.ts)
    if (Object.values(params).some((v) => v === null)) return Alert.alert('This page needs a signal', 'It opens as soon as the phone reaches us again.');
    if (!pane?.open(screen, params)) nav.navigate('Page', { screen, params });
  };
}
