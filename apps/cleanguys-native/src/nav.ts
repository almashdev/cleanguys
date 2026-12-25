import { useContext } from 'react';
import { useNavigation } from '@react-navigation/native';
import { Pane } from './ui/pane';

/** Open a detail screen by its name (a slice's `screens` key): `const go = useGo(); go('Job', { id })`. From a list with its
 *  page beside it, the row opens there. */
export function useGo() {
  const nav = useNavigation<{ navigate: (name: 'Page', p: { screen: string; params: Record<string, string> }) => void }>(); const pane = useContext(Pane);
  return (screen: string, params: Record<string, string> = {}) => { if (!pane?.open(screen, params)) nav.navigate('Page', { screen, params }); };
}
