import { useNavigation } from '@react-navigation/native';

/** Open a detail screen by its name (a slice's `screens` key): `const go = useGo(); go('Job', { id })`. */
export function useGo() {
  const nav = useNavigation<{ navigate: (name: 'Page', p: { screen: string; params: Record<string, string> }) => void }>();
  return (screen: string, params: Record<string, string> = {}) => nav.navigate('Page', { screen, params });
}
