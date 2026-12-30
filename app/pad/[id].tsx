import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { RoundSheet } from '@/components/RoundSheet';
import { Status } from '@/components/Status';
import { Text } from '@/components/Text';
import { errorMessage } from '@/lib/errorMessage';
import { displayName, resultOf } from '@/lib/games/game';
import { removeRound, setRound, totals, type PadGame, type Round } from '@/lib/games/pad';
import { loadGame, updateGame } from '@/lib/games/store';
import { theme } from '@/lib/theme';

function loadPad(id: string): PadGame | null {
  const game = loadGame(id);
  return game?.type === 'pad' ? game : null;
}

export default function PadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game, setGame] = useState(() => loadPad(id));
  // Names may have changed on the results screen.
  useFocusEffect(useCallback(() => setGame(loadPad(id)), [id]));
  /** Index of the round being entered; one past the last for a new round. */
  const [editing, setEditing] = useState<number | null>(null);

  if (!game) return <Status text="This game could not be found." />;

  const { rounds } = game;
  const change = (part: Partial<Pick<PadGame, 'rounds' | 'finished'>>): boolean => {
    try {
      updateGame(id, part);
      setGame({ ...game, ...part });
      return true;
    } catch (e) {
      Alert.alert('Could not save', errorMessage(e));
      return false;
    }
  };
  const saveRounds = (next: Round[]) => {
    if (change({ rounds: next, finished: false })) setEditing(null);
  };
  const showResults = () => {
    if (change({ finished: true })) router.push({ pathname: '/results/[id]', params: { id } });
  };

  const { headline, rows } = resultOf(game);
  const names = game.players.map((_, i) => {
    const row = rows.find((r) => r.key === String(i));
    return row ? displayName(row) : '';
  });
  const sums = totals(game);
  const spoken = (values: readonly (number | null)[]) =>
    names.map((name, i) => `${name} ${values[i] ?? 'no score'}`).join(', ');

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <Stack.Screen options={{ title: game.title || 'Score pad' }} />
      <Text style={styles.headline} accessibilityRole="header">
        {headline}
      </Text>
      <ScrollView style={{ flex: 1 }}>
        {/* Many players do not fit side by side. */}
        <ScrollView horizontal contentContainerStyle={{ flexGrow: 1 }}>
          <View style={styles.table}>
            <View style={[styles.row, styles.totals]} accessible accessibilityLabel={`Totals: ${spoken(sums)}`}>
              <Text style={[styles.round, { color: theme.text }]}>Total</Text>
              {names.map((name, i) => (
                <View key={i} style={styles.cell}>
                  <Text style={styles.name} numberOfLines={1}>
                    {name}
                  </Text>
                  <Text style={styles.total} numberOfLines={1} adjustsFontSizeToFit>
                    {sums[i]}
                  </Text>
                </View>
              ))}
            </View>
            {rounds.map((round, r) => (
              <Pressable
                key={r}
                accessibilityRole="button"
                accessibilityLabel={`Round ${r + 1}: ${spoken(round)}`}
                accessibilityHint="Opens the round to correct it"
                onPress={() => setEditing(r)}
                style={({ pressed }) => [styles.row, r > 0 && styles.line, pressed && { opacity: 0.6 }]}>
                <Text style={styles.round}>{r + 1}</Text>
                {names.map((_, i) => (
                  <Text key={i} style={[styles.cell, styles.points]}>
                    {round[i] ?? '–'}
                  </Text>
                ))}
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <Text style={styles.note}>
          {rounds.length > 0
            ? 'Tap a round to correct it.'
            : 'Add the points of each round, or only the final scores as a single round.'}
        </Text>
      </ScrollView>
      <View style={styles.actions}>
        <Button title="Add round" primary onPress={() => setEditing(rounds.length)} />
        <Button title="Results" disabled={rounds.length === 0} onPress={showResults} />
      </View>
      {editing !== null && (
        <RoundSheet
          title={`Round ${editing + 1}`}
          names={names}
          initial={rounds[editing]}
          onSave={(round) => saveRounds(setRound(rounds, editing, round))}
          onDelete={
            editing < rounds.length ? () => saveRounds(removeRound(rounds, editing)) : undefined
          }
          onClose={() => setEditing(null)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 16, gap: 12, width: '100%', maxWidth: 800, alignSelf: 'center' },
  headline: { color: theme.text, fontSize: 28, fontWeight: '700' },
  table: { flexGrow: 1 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 8 },
  totals: { borderRadius: 9, backgroundColor: theme.brand },
  line: { borderTopWidth: 1, borderColor: theme.line },
  round: { width: 56, paddingLeft: 10, color: theme.muted, fontSize: 15 },
  // Equal widths in every row keep the columns aligned.
  cell: { flexGrow: 1, flexShrink: 0, flexBasis: 84, width: 84, paddingHorizontal: 4 },
  name: { color: theme.text, fontSize: 14, textAlign: 'center' },
  total: {
    color: theme.text,
    fontSize: 26,
    fontWeight: '700',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  points: { color: theme.text, fontSize: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
  note: { color: theme.muted, fontSize: 14, lineHeight: 19, marginTop: 12 },
  actions: { gap: 10 },
});
