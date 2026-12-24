import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@almash/kit/native-app/theme';
import type { IconName } from '../menu';

// The app's line icons, 24 by 24, drawn with the phone's own vector engine. An icon always sits beside its word, so it is
// hidden from a screen reader.
const D: Record<IconName, string> = {
  home: 'M3 11 L12 3 L21 11 M5 9.5 V21 H10 V14.5 H14 V21 H19 V9.5',
  services: 'M12 3 L14 9.5 L20.5 12 L14 14.5 L12 21 L10 14.5 L3.5 12 L10 9.5 Z',
  quote: 'M14 3 H6 V21 H18 V7 Z M14 3 V7 H18 M9 12 H15 M9 16 H15',
  user: 'M12 12 A4 4 0 1 0 12 4 A4 4 0 1 0 12 12 M4.5 21 A7.5 7.5 0 0 1 19.5 21',
  all: 'M4 4 H10 V10 H4 Z M14 4 H20 V10 H14 Z M4 14 H10 V20 H4 Z M14 14 H20 V20 H14 Z',
  history: 'M12 21 A9 9 0 1 0 12 3 A9 9 0 1 0 12 21 M12 7.5 V12 L15 14',
  bell: 'M6 16 V11 A6 6 0 0 1 18 11 V16 L20 18 H4 Z M10 21 H14',
  calendar: 'M4 6 H20 V20 H4 Z M4 10.5 H20 M8.5 3.5 V7.5 M15.5 3.5 V7.5',
  jobs: 'M4 8 H20 V19.5 H4 Z M9 8 V5 H15 V8 M4 13 H20',
  money: 'M12 3 V21 M16.5 7 C15.5 5.7 14 5.2 12 5.2 C9.5 5.2 7.8 6.4 7.8 8.4 C7.8 12.8 16.4 11 16.4 15.4 C16.4 17.5 14.6 18.8 12 18.8 C9.8 18.8 8.2 18 7.3 16.6',
  today: 'M12 16.5 A4.5 4.5 0 1 0 12 7.5 A4.5 4.5 0 1 0 12 16.5 M12 2.5 V4.5 M12 19.5 V21.5 M2.5 12 H4.5 M19.5 12 H21.5 M5.3 5.3 L6.7 6.7 M17.3 17.3 L18.7 18.7 M5.3 18.7 L6.7 17.3 M17.3 6.7 L18.7 5.3',
  crew: 'M9 11.5 A3.5 3.5 0 1 0 9 4.5 A3.5 3.5 0 1 0 9 11.5 M2.5 20 A6.5 6.5 0 0 1 15.5 20 M15.5 4.8 A3.5 3.5 0 0 1 15.5 11.2 M18 14.3 A6.5 6.5 0 0 1 21.5 20',
  folder: 'M3 6 H9.5 L11.5 8.5 H21 V19 H3 Z',
  chat: 'M4 5 H20 V16.5 H11 L6.5 20.5 V16.5 H4 Z',
  todo: 'M4 4 H20 V20 H4 Z M8 12 L11 15 L16.5 9',
  chart: 'M4 20 H20 M7 20 V12 M12 20 V5 M17 20 V9',
  search: 'M10.5 17 A6.5 6.5 0 1 0 10.5 4 A6.5 6.5 0 1 0 10.5 17 M15.5 15.5 L20.5 20.5',
  settings: 'M4 7 H12 M16 7 H20 M14 9.2 A2.2 2.2 0 1 0 14 4.8 A2.2 2.2 0 1 0 14 9.2 M4 17 H8 M12 17 H20 M10 19.2 A2.2 2.2 0 1 0 10 14.8 A2.2 2.2 0 1 0 10 19.2',
  book: 'M12 6.5 C10 5 7 4.5 3.5 5 V19 C7 18.5 10 19 12 20.5 C14 19 17 18.5 20.5 19 V5 C17 4.5 14 5 12 6.5 Z M12 6.5 V20.5',
  map: 'M12 21 C8 16.5 5.5 13 5.5 9.7 A6.5 6.5 0 0 1 18.5 9.7 C18.5 13 16 16.5 12 21 Z M12 12 A2.3 2.3 0 1 0 12 7.4 A2.3 2.3 0 1 0 12 12',
  star: 'M12 3.5 L14.6 9 L20.5 9.8 L16.2 14 L17.3 20 L12 17 L6.7 20 L7.8 14 L3.5 9.8 L9.4 9 Z',
  shield: 'M12 3 L19.5 6 V11.5 C19.5 16 16.5 19.5 12 21 C7.5 19.5 4.5 16 4.5 11.5 V6 Z',
  globe: 'M12 21 A9 9 0 1 0 12 3 A9 9 0 1 0 12 21 M3 12 H21 M12 3 C9 6 8 9 8 12 C8 15 9 18 12 21 M12 3 C15 6 16 9 16 12 C16 15 15 18 12 21',
  phone: 'M7 3 H17 V21 H7 Z M11 18 H13',
  alert: 'M12 4 L21 20 H3 Z M12 10 V14.5 M12 17 V17.3',
  gift: 'M4 9 H20 V13 H4 Z M5.5 13 V20.5 H18.5 V13 M12 9 V20.5 M12 9 C9 9 7.5 7.8 7.5 6.3 C7.5 3.8 11 3.5 12 9 C13 3.5 16.5 3.8 16.5 6.3 C16.5 7.8 15 9 12 9',
  exit: 'M10 4 H4.5 V20 H10 M9.5 12 H20 M16 8 L20 12 L16 16',
  tools: 'M14.5 6.5 A4 4 0 0 1 20 11.5 L17 9 L15.5 10.5 L18 13 A4 4 0 0 1 12.8 11.5 L6 19.5 L4.5 18 L12.5 11 A4 4 0 0 1 14.5 6.5',
  next: 'M9 5 L16 12 L9 19',
  down: 'M5 9 L12 16 L19 9',
  back: 'M15 5 L8 12 L15 19',
  check: 'M5 12.5 L10 17.5 L19.5 7',
  help: 'M12 21 A9 9 0 1 0 12 3 A9 9 0 1 0 12 21 M9.3 9.5 A2.8 2.8 0 1 1 12 12.6 V14 M12 16.8 V17.1'
};
export function Icon({ name, size = 24, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={D[name]} fill="none" stroke={color ?? c.ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The CleanGuys house, the site's header mark (the paths of HeroMark), still and small, readable in light and dark. */
export function HouseMark({ size = 26 }: { size?: number }) {
  const { c, dark } = useTheme();
  const line = { fill: 'none', stroke: dark ? c.text : '#0F1F1F', strokeWidth: 8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size * 1.1} viewBox="0 0 100 110" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d="M8 103 L8 50 L50 5 L92 50 L92 103" {...line} />
      <Path d="M30 103 L30 63" {...line} />
      <Path d="M70 103 L70 63" {...line} />
      <Path d="M50 96 C50 96 29 83 29 70 C29 61 37 56 44 61 C47 63 50 68 50 68 C50 68 53 63 56 61 C63 56 71 61 71 70 C71 83 50 96 50 96 Z" fill={dark ? '#2BC4C4' : '#009B9B'} />
    </Svg>
  );
}
