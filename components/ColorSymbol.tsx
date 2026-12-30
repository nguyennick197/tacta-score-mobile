import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { CARD } from '@/lib/theme';
import type { TactaColor } from '@/lib/vision/colors';

/** A color's deck symbol on a tile of that color. */
export function ColorSymbol({ color, size }: { color: TactaColor; size: number }) {
  const symbol = size * 0.6;
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: size / 4, backgroundColor: CARD[color].fill },
      ]}>
      <Image source={CARD[color].symbol} style={{ width: symbol, height: symbol }} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
