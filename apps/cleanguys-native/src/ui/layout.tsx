import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { shapeOf, type Edges, type Shape } from './shape';

/** The shape of the window now. It is read at every draw, so folding, opening or turning the phone lays the screen out again. */
export function useShape(tabs = true): Shape & { edges: Edges } {
  const { width, height } = useWindowDimensions(); const edges = useSafeAreaInsets();
  return { ...shapeOf(width, height, edges, tabs), edges };
}
