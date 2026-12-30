import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CARD, theme } from '@/lib/theme';
import { TACTA_COLORS, type TactaColor } from '@/lib/vision/colors';

interface Props {
  scores: Record<TactaColor, number>;
  /** With these, colors can be picked; without them the row only shows scores. */
  selected?: TactaColor;
  onSelect?: (color: TactaColor) => void;
}

export function ScoreRow({ scores, selected, onSelect }: Props) {
  const best = Math.max(...Object.values(scores));
  return (
    <View style={styles.row}>
      {TACTA_COLORS.map((c) => {
        const winner = best > 0 && scores[c] === best;
        return (
          <Pressable
            key={c}
            disabled={!onSelect}
            onPress={() => onSelect?.(c)}
            accessibilityRole={onSelect ? 'button' : 'text'}
            accessibilityState={onSelect && { selected: selected === c }}
            accessibilityLabel={`${CARD[c].name}, ${scores[c]} points${winner ? ', highest score' : ''}`}
            accessibilityHint={onSelect && 'Selects this color for adding dots'}
            style={[styles.score, onSelect && selected === c && { borderColor: theme.text }]}>
            <View style={[styles.symbol, { backgroundColor: CARD[c].fill }]}>
              <Image source={CARD[c].symbol} style={{ width: 20, height: 20 }} />
            </View>
            <Text style={[styles.points, scores[c] === 0 && { color: theme.muted }]}>{scores[c]}</Text>
            <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
              {winner ? '★ ' : ''}
              {CARD[c].name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6 },
  score: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: theme.panel,
  },
  symbol: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  points: { color: theme.text, fontSize: 24, fontWeight: '700', fontVariant: ['tabular-nums'] },
  label: { color: theme.muted, fontSize: 11 },
});
