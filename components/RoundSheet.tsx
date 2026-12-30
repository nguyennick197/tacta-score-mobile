import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Text, TextInput } from '@/components/Text';
import { ToolButton } from '@/components/ToolButton';
import { MAX_DIGITS, parsePoints, type Round } from '@/lib/games/pad';
import { theme } from '@/lib/theme';

interface Props {
  title: string;
  names: readonly string[];
  /** Missing for a new round. */
  initial?: Round;
  onSave: (round: Round) => void;
  onDelete?: () => void;
  onClose: () => void;
}

/** Enters the points of one round. */
export function RoundSheet({ title, names, initial, onSave, onDelete, onClose }: Props) {
  const [entries, setEntries] = useState(() =>
    names.map((_, i) => {
      const points = initial?.[i] ?? null;
      const digits = points === null ? '' : String(Math.abs(points));
      return { initial: digits, digits, negative: (points ?? 0) < 0 };
    }),
  );
  const change = (index: number, part: { digits?: string; negative?: boolean }) =>
    setEntries((all) => all.map((e, i) => (i === index ? { ...e, ...part } : e)));

  const points = entries.map((e) => parsePoints(e.digits, e.negative));
  const round = points.filter((p) => p !== undefined);
  const invalid = round.length < points.length;
  const save = () => onSave(round);

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <View style={{ width: 90, flexDirection: 'row' }}>
            <ToolButton title="Cancel" onPress={onClose} />
          </View>
        </View>
        <ScrollView
          contentContainerStyle={styles.list}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled">
          {names.map((name, i) => (
            <View key={i} style={styles.row}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
              {/* The number keyboard has no minus key. */}
              <View style={styles.sign}>
                <ToolButton
                  title="−"
                  label={`Minus points for ${name}`}
                  active={entries[i].negative}
                  onPress={() => change(i, { negative: !entries[i].negative })}
                />
              </View>
              <TextInput
                style={[styles.input, points[i] === undefined && { borderColor: theme.warn }]}
                defaultValue={entries[i].initial}
                onChangeText={(digits) => change(i, { digits })}
                keyboardType="number-pad"
                autoFocus={i === 0 && !initial}
                selectTextOnFocus
                maxLength={MAX_DIGITS}
                placeholder="0"
                placeholderTextColor={theme.muted}
                accessibilityLabel={`Points for ${name}`}
              />
            </View>
          ))}
          {invalid && <Text style={styles.warning}>Points must be whole numbers.</Text>}
          <Button
            title="Save round"
            primary
            disabled={invalid || round.every((p) => p === null)}
            onPress={save}
          />
          {onDelete && <Button title="Delete round" onPress={onDelete} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: theme.bg, padding: 16, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: theme.text, fontSize: 22, fontWeight: '700' },
  list: { gap: 12, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, color: theme.text, fontSize: 18, fontWeight: '700' },
  sign: { width: 48, flexDirection: 'row' },
  input: {
    width: 110,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: theme.panel,
    color: theme.text,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'right',
  },
  warning: { color: theme.warn, fontSize: 14 },
});
