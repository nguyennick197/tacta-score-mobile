import { Canvas, Group, Picture } from '@shopify/react-native-skia';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { cardPicture } from '@/components/cardPicture';
import { Text } from '@/components/Text';
import { ToolButton } from '@/components/ToolButton';
import { CARD_H, CARD_W, CARDS } from '@/lib/board/cards';
import { cardIdentity } from '@/lib/board/layout';
import { CARD, stage, theme } from '@/lib/theme';
import { TACTA_COLORS, type TactaColor } from '@/lib/vision/colors';

const WIDTH = 84;
const SCALE = WIDTH / CARD_W;
const HEIGHT = CARD_H * SCALE;

interface Props {
  title: string;
  initialColor: TactaColor;
  /** The `cardIdentity` of every card already on the board. */
  used: ReadonlySet<string>;
  onPick: (cardId: string, color: TactaColor) => void;
  onClose: () => void;
}

export function CardPicker({ title, initialColor, used, onPick, onClose }: Props) {
  const [color, setColor] = useState(initialColor);
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <View style={{ width: 90 }}>
            <ToolButton title="Cancel" onPress={onClose} />
          </View>
        </View>
        <View style={styles.colors}>
          {TACTA_COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityRole="button"
              accessibilityLabel={CARD[c].name}
              accessibilityState={{ selected: c === color }}
              style={[
                styles.color,
                { backgroundColor: CARD[c].fill },
                c === color && { borderColor: theme.text },
              ]}>
              <Text style={styles.colorName} numberOfLines={1} adjustsFontSizeToFit>
                {CARD[c].name}
              </Text>
            </Pressable>
          ))}
        </View>
        <ScrollView contentContainerStyle={styles.grid}>
          {CARDS.map((card) => {
            const onBoard = used.has(cardIdentity({ color, cardId: card.id }));
            return (
              <Pressable
                key={card.id}
                onPress={() => onPick(card.id, color)}
                accessibilityRole="button"
                accessibilityLabel={`${CARD[color].name} ${card.value} ${card.suit}${onBoard ? ', already on the board' : ''}`}
                style={{ opacity: onBoard ? 0.35 : 1 }}>
                <Canvas style={{ width: WIDTH, height: HEIGHT }} pointerEvents="none">
                  <Group transform={[{ translateX: WIDTH / 2 }, { translateY: HEIGHT / 2 }, { scale: SCALE }]}>
                    <Picture picture={cardPicture(card.id, color, false)} />
                  </Group>
                </Canvas>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={styles.note}>Faded cards are already on the board.</Text>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: theme.bg, padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: theme.text, fontSize: 22, fontWeight: '700' },
  colors: { flexDirection: 'row', gap: 8 },
  color: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorName: { color: stage.bg, fontSize: 12, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' },
  note: { color: theme.muted, fontSize: 14, textAlign: 'center' },
});
