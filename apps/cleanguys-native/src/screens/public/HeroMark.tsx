import { useEffect, useRef } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '@almash/kit/native-app/theme';

// The CleanGuys house mark above the home hero's heading, drawn in as the site does (src/features/home/HeroMark.tsx, same
// paths): the roof and walls trace themselves (300 ms), then the two pillars (300 ms, after 300 ms), then the heart fades
// in (300 ms from 200 ms). Once for each time the app opens; under reduced motion the mark shows at once.
const HOUSE = 'M8 103 L8 50 L50 5 L92 50 L92 103';
const PILLAR_L = 'M30 103 L30 63';
const PILLAR_R = 'M70 103 L70 63';
const HEART = 'M50 96 C50 96 29 83 29 70 C29 61 37 56 44 61 C47 63 50 68 50 68 C50 68 53 63 56 61 C63 56 71 61 71 70 C71 83 50 96 50 96 Z';
// real path lengths (the native Path has no pathLength): walls 53 + roof 2 x 61.55 + 53, pillars 40
const LEN_HOUSE = 229.1;
const LEN_PILLAR = 40;
const ease = Easing.bezier(0.4, 0, 0.2, 1);
let drawn = false;

const AnimatedPath = Animated.createAnimatedComponent(Path);

export function HeroMark() {
  const { c, reduce, dark } = useTheme();
  const play = useRef(!reduce && !drawn).current;
  const house = useRef(new Animated.Value(play ? LEN_HOUSE : 0)).current;
  const pillars = useRef(new Animated.Value(play ? LEN_PILLAR : 0)).current;
  const heart = useRef(new Animated.Value(play ? 0 : 1)).current;
  useEffect(() => {
    drawn = true;
    if (!play) return;
    const a = Animated.parallel([
      Animated.timing(house, { toValue: 0, duration: 300, easing: ease, useNativeDriver: false }),
      Animated.timing(pillars, { toValue: 0, duration: 300, delay: 300, easing: ease, useNativeDriver: false }),
      Animated.timing(heart, { toValue: 1, duration: 300, delay: 200, easing: Easing.bezier(0, 0, 0.2, 1), useNativeDriver: false })
    ]);
    a.start();
    return () => a.stop();
  }, [play, house, pillars, heart]);
  const stroke = dark ? c.text : '#0F1F1F';
  const common = { fill: 'none', stroke, strokeWidth: 7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={51} height={56} viewBox="0 0 100 110" accessibilityLabel="CleanGuys" accessibilityRole="image">
      <AnimatedPath d={HOUSE} {...common} strokeDasharray={[LEN_HOUSE, LEN_HOUSE]} strokeDashoffset={house} />
      <AnimatedPath d={PILLAR_L} {...common} strokeDasharray={[LEN_PILLAR, LEN_PILLAR]} strokeDashoffset={pillars} />
      <AnimatedPath d={PILLAR_R} {...common} strokeDasharray={[LEN_PILLAR, LEN_PILLAR]} strokeDashoffset={pillars} />
      <AnimatedPath d={HEART} fill={dark ? '#2BC4C4' : '#009B9B'} fillOpacity={heart} />
    </Svg>
  );
}
