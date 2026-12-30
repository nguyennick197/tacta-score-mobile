import { ImageFormat, makeImageFromView } from '@shopify/react-native-skia';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { ColorSymbol } from '@/components/ColorSymbol';
import { Status } from '@/components/Status';
import { photoAsPngBase64 } from '@/lib/analyzePhoto';
import { errorMessage } from '@/lib/errorMessage';
import { colorsInPlay, finalScores, type Game } from '@/lib/games/game';
import { buildReport } from '@/lib/games/report';
import { headline, rank } from '@/lib/games/results';
import { loadGame, photoUri, updateGame } from '@/lib/games/store';
import { shareFile } from '@/lib/shareFile';
import { CARD, theme } from '@/lib/theme';
import type { TactaColor } from '@/lib/vision/colors';

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game] = useState(() => loadGame(id));
  return game ? <Results game={game} /> : <Status text="This game could not be found." />;
}

function Results({ game }: { game: Game }) {
  const [players, setPlayers] = useState(game.players);
  const [busy, setBusy] = useState(false);
  const card = useRef<View>(null);

  const standings = rank(colorsInPlay(game), finalScores(game));
  const nameOf = (color: TactaColor) => players[color]?.trim() || CARD[color].name;
  useEffect(() => updateGame(game.id, { players }), [game.id, players]);

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      Alert.alert('Could not share', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const sharePicture = async () => {
    const image = await makeImageFromView(card);
    if (!image) throw new Error('The picture could not be made.');
    await shareFile('tacta-results.png', image.encodeToBytes(ImageFormat.PNG, 100), 'image/png');
  };
  const shareReport = async () => {
    const report = buildReport(game, await photoAsPngBase64(photoUri(game.id)));
    await shareFile(`tacta-report-${game.id}.json`, JSON.stringify(report), 'application/json');
  };
  const confirmReport = () =>
    Alert.alert(
      'Report a wrong score',
      'First correct the dots or cards, so that the report has the right answer. It contains your photo and the corrected score, but no names. You choose where to send it.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Create report', onPress: () => run(shareReport) },
      ],
    );

  return (
    <ScrollView
      contentContainerStyle={styles.screen}
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled">
      {/* `collapsable` keeps Android from removing the view that is made into a picture. */}
      <View ref={card} collapsable={false} style={styles.card}>
        <Text style={styles.headline} accessibilityRole="header">
          {headline(standings, nameOf)}
        </Text>
        <Text style={styles.date}>
          TACTA · {new Date(game.playedAt).toLocaleDateString(undefined, { dateStyle: 'long' })}
        </Text>
        {standings.map(({ color, points, place }) => (
          <View key={color} style={[styles.row, place === 1 && { borderColor: theme.text }]}>
            <Text style={styles.place}>{place}</Text>
            <ColorSymbol color={color} size={40} />
            <TextInput
              style={styles.name}
              // Not controlled by `value`, which can drop letters during fast typing.
              defaultValue={game.players[color]}
              onChangeText={(name) => setPlayers((all) => ({ ...all, [color]: name }))}
              placeholder={CARD[color].name}
              placeholderTextColor={theme.text}
              accessibilityLabel={`Player name for ${CARD[color].name}`}
              maxLength={24}
              autoCorrect={false}
              returnKeyType="done"
            />
            <Text style={styles.points} accessibilityLabel={`${points} points`}>
              {points}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>
        Tap a name to change it. Score taken from the{' '}
        {game.counted === 'board' && game.board ? 'rebuilt board' : 'photo'}.
      </Text>
      <Button title="Share picture" primary disabled={busy} onPress={() => run(sharePicture)} />
      <Button title="Report a wrong score" disabled={busy} onPress={confirmReport} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: theme.bg, padding: 8, gap: 10 },
  headline: { color: theme.text, fontSize: 32, fontWeight: '800' },
  date: { color: theme.muted, fontSize: 15, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: theme.panel,
  },
  place: { color: theme.muted, fontSize: 18, fontWeight: '700', width: 20, textAlign: 'center' },
  name: { flex: 1, minHeight: 44, color: theme.text, fontSize: 19, fontWeight: '600' },
  points: { color: theme.text, fontSize: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  note: { color: theme.muted, fontSize: 14, lineHeight: 19 },
});
