import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ToolRow } from '@/components/Panel';
import { Text, TextInput } from '@/components/Text';
import { ToolButton } from '@/components/ToolButton';
import { errorMessage } from '@/lib/errorMessage';
import { MAX_PLAYERS, MIN_PLAYERS } from '@/lib/games/pad';
import { createGame, listGames } from '@/lib/games/store';
import { theme } from '@/lib/theme';

/** The same people often play again, so their names are filled in. */
function lastPlayers(): readonly string[] {
  const last = listGames().find((g) => g.type === 'pad');
  return last?.type === 'pad' ? last.players : ['', ''];
}

export default function NewPad() {
  const [title, setTitle] = useState('');
  const [players, setPlayers] = useState(() => lastPlayers().map((name, key) => ({ key, name, initial: name })));
  const nextKey = useRef(MAX_PLAYERS);
  const [lowestWins, setLowestWins] = useState(false);

  const addPlayer = () => {
    const key = nextKey.current++;
    setPlayers((all) => [...all, { key, name: '', initial: '' }]);
  };
  const start = () => {
    const now = Date.now();
    const id = String(now);
    try {
      createGame({
        version: 2,
        type: 'pad',
        id,
        playedAt: now,
        title: title.trim(),
        players: players.map((p) => p.name.trim()),
        rounds: [],
        lowestWins,
        finished: false,
      });
      router.replace({ pathname: '/pad/[id]', params: { id } });
    } catch (e) {
      Alert.alert('Could not start the game', errorMessage(e));
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled">
      <Text style={styles.label}>Game</Text>
      <TextInput
        style={styles.input}
        onChangeText={setTitle}
        placeholder="Name (optional)"
        placeholderTextColor={theme.muted}
        accessibilityLabel="Name of the game"
        maxLength={40}
        // It would change names such as "Catan" when Return is pressed.
        autoCorrect={false}
        returnKeyType="done"
      />

      <Text style={styles.label}>Players</Text>
      {players.map(({ key, name, initial }, i) => (
        <View key={key} style={styles.player}>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            // The name as it was at first: following each letter would act like
            // `value`, which can drop letters during fast typing.
            defaultValue={initial}
            onChangeText={(text) =>
              setPlayers((all) => all.map((p) => (p.key === key ? { ...p, name: text } : p)))
            }
            placeholder={`Player ${i + 1}`}
            placeholderTextColor={theme.muted}
            accessibilityLabel={`Name of player ${i + 1}`}
            maxLength={24}
            autoCorrect={false}
            returnKeyType="done"
          />
          {players.length > MIN_PLAYERS && (
            <View style={styles.remove}>
              <ToolButton
                title="Remove"
                label={`Remove ${name.trim() || `player ${i + 1}`}`}
                onPress={() => setPlayers((all) => all.filter((p) => p.key !== key))}
              />
            </View>
          )}
        </View>
      ))}
      <ToolRow>
        <ToolButton title="Add player" disabled={players.length >= MAX_PLAYERS} onPress={addPlayer} />
      </ToolRow>

      <Text style={styles.label}>Who wins</Text>
      <ToolRow>
        <ToolButton title="Highest score" active={!lowestWins} onPress={() => setLowestWins(false)} />
        <ToolButton title="Lowest score" active={lowestWins} onPress={() => setLowestWins(true)} />
      </ToolRow>

      <View style={{ marginTop: 16 }}>
        <Button title="Start" primary onPress={start} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  label: { color: theme.muted, fontSize: 15, fontWeight: '700', marginTop: 8 },
  input: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: theme.panel,
    color: theme.text,
    fontSize: 17,
  },
  player: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  remove: { width: 84, flexDirection: 'row' },
});
