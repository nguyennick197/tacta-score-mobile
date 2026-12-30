import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { ColorSymbol } from '@/components/ColorSymbol';
import { Status } from '@/components/Status';
import { ToolButton } from '@/components/ToolButton';
import { colorsInPlay, finalScores, type Game } from '@/lib/games/game';
import { headline, rank } from '@/lib/games/results';
import { deleteGame, listGames, photoUri } from '@/lib/games/store';
import { CARD, theme } from '@/lib/theme';

export default function Games() {
  const [games, setGames] = useState(listGames);
  // Scores and names may have changed in the screens opened from here.
  useFocusEffect(useCallback(() => setGames(listGames()), []));

  const confirmDelete = (game: Game) =>
    Alert.alert('Delete this game?', 'Its photo and score will be removed from this device.', [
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
  const standings = rank(colorsInPlay(game), finalScores(game));
  const title = headline(standings, (c) => game.players[c]?.trim() || CARD[c].name);
  const date = new Date(game.playedAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title} ${date}`}
        onPress={() => router.push({ pathname: '/game/[id]', params: { id: game.id } })}
        style={({ pressed }) => [styles.open, pressed && { opacity: 0.7 }]}>
        <Image source={{ uri: photoUri(game.id) }} style={styles.photo} contentFit="cover" />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.date}>{date}</Text>
          <View style={styles.scores}>
            {standings.map(({ color, points }) => (
              <View key={color} style={styles.score}>
                <ColorSymbol color={color} size={20} />
                <Text style={styles.points}>{points}</Text>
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
  points: { color: theme.text, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] },
  delete: { width: 68, flexDirection: 'row' },
});
