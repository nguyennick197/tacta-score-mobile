import { View } from 'react-native';

import { CARD } from '@/lib/theme';
import type { TactaColor } from '@/lib/vision/colors';

/** Stands for a player's color. */
export function ColorTile({ color, size }: { color: TactaColor; size: number }) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 4, backgroundColor: CARD[color].fill }}
    />
  );
}
