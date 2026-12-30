import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { ColorTile } from '@/components/ColorTile';
import { Status } from '@/components/Status';
import { Text } from '@/components/Text';
import { ToolButton } from '@/components/ToolButton';
import { displayName, resultOf, type Game } from '@/lib/games/game';
import { deleteGame, listGames, photoUri } from '@/lib/games/store';
import { theme } from '@/lib/theme';

export default function Games() {
  const [games, setGames] = useState(listGames);
  // Scores and names may have changed in the screens opened from here.
  useFocusEffect(useCallback(() => setGames(listGames()), []));

  const confirmDelete = (game: Game) =>
    Alert.alert('Delete this game?', 'It will be removed from this device.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteGame(game.id);
          setGames(listGames());
        },
      },
    ]);

  if (games.length === 0) return <Status text="Games you score are saved here." />;
  return (
    <FlatList
      data={games}
      keyExtractor={(game) => game.id}
      contentContainerStyle={styles.list}
      renderItem={({ item }) => <GameRow game={item} onDelete={() => confirmDelete(item)} />}
    />
  );
}

function GameRow({ game, onDelete }: { game: Game; onDelete: () => void }) {
  const { headline, rows } = resultOf(game);
  const date = new Date(game.playedAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const details = game.type === 'pad' && game.title ? `${game.title} · ${date}` : date;
  const spokenScores = rows.map((row) => `${displayName(row)} ${row.points}`).join(', ');
  const open = () =>
    router.push({
      pathname: game.type === 'pad' ? '/pad/[id]' : '/game/[id]',
      params: { id: game.id },
    });
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${headline} ${details}. ${spokenScores}`}
        onPress={open}
        style={({ pressed }) => [styles.open, pressed && { opacity: 0.7 }]}>
        {game.type === 'tacta' && (
          <Image source={{ uri: photoUri(game.id) }} style={styles.photo} contentFit="cover" />
        )}
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>
            {headline}
          </Text>
          <Text style={styles.date}>{details}</Text>
          <View style={styles.scores}>
            {rows.map((row) => (
              <View key={row.key} style={styles.score}>
                {row.color ? (
                  <ColorTile color={row.color} size={20} />
                ) : (
                  <Text style={styles.date}>{displayName(row)}</Text>
                )}
                <Text style={styles.points}>{row.points}</Text>
              </View>
            ))}
          </View>
        </View>
      </Pressable>
      <View style={styles.delete}>
        <ToolButton title="Delete" onPress={onDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: 16, gap: 12, width: '100%', maxWidth: 640, alignSelf: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: theme.panel,
  },
  open: { flex: 1, flexDirection: 'row', gap: 12 },
  photo: { width: 72, height: 72, borderRadius: 8, backgroundColor: theme.line },
  text: { flex: 1, gap: 4 },
  title: { color: theme.text, fontSize: 17, fontWeight: '700' },
  date: { color: theme.muted, fontSize: 13 },
  scores: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  score: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  points: { color: theme.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
  delete: { width: 68, flexDirection: 'row' },
});
