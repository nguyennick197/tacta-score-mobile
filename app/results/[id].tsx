import { ImageFormat, makeImageFromView } from '@shopify/react-native-skia';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { Button } from '@/components/Button';
import { ColorTile } from '@/components/ColorTile';
import { Status } from '@/components/Status';
import { Text, TextInput } from '@/components/Text';
import { photoAsPngBase64 } from '@/lib/analyzePhoto';
import { errorMessage } from '@/lib/errorMessage';
import { displayName, renamePlayer, resultOf, type Game } from '@/lib/games/game';
import { buildReport } from '@/lib/games/report';
import { loadGame, photoUri, savePlayerName } from '@/lib/games/store';
import type { TactaGame } from '@/lib/games/tacta';
import { SUPPORT_EMAIL } from '@/lib/privacy';
import { shareFile } from '@/lib/shareFile';
import { theme } from '@/lib/theme';

export default function ResultsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game] = useState(() => loadGame(id));
  return game ? <Results game={game} /> : <Status text="This game could not be found." />;
}

function Results({ game: opened }: { game: Game }) {
  const [game, setGame] = useState(opened);
  const [initialNames] = useState(() =>
    Object.fromEntries(resultOf(opened).rows.map((r) => [r.key, r.typed])),
  );
  const [busy, setBusy] = useState(false);
  const card = useRef<View>(null);

  const { headline, rows } = resultOf(game);
  const rename = (key: string, name: string) => {
    setGame((g) => renamePlayer(g, key, name));
    savePlayerName(game.id, key, name);
  };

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
    await shareFile('results.png', image.encodeToBytes(ImageFormat.PNG, 100), 'image/png');
  };
  const shareReport = async (scanned: TactaGame) => {
    const report = buildReport(scanned, await photoAsPngBase64(photoUri(scanned.id)));
    await shareFile(`score-report-${scanned.id}.json`, JSON.stringify(report), 'application/json');
  };
  const confirmReport = (scanned: TactaGame) =>
    Alert.alert(
      'Report a wrong score',
      `First correct the dots or cards, so that the report has the right answer. It contains your photo and the corrected score, but no names. To help us improve, email it to ${SUPPORT_EMAIL}.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Create report', onPress: () => run(() => shareReport(scanned)) },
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
          {headline}
        </Text>
        <Text style={styles.date}>
          {game.type === 'pad' && game.title ? `${game.title} · ` : ''}
          {new Date(game.playedAt).toLocaleDateString(undefined, { dateStyle: 'long' })}
        </Text>
        {rows.map((player) => (
          <View key={player.key} style={[styles.row, player.place === 1 && { backgroundColor: theme.highlight }]}>
            <Text style={styles.place}>{player.place}</Text>
            {player.color && <ColorTile color={player.color} size={40} />}
            <TextInput
              style={styles.name}
              // The name as it was at first: following each letter would act like
              // `value`, which can drop letters during fast typing.
              defaultValue={initialNames[player.key]}
              onChangeText={(name) => rename(player.key, name)}
              placeholder={player.fallback}
              placeholderTextColor={theme.text}
              accessibilityLabel={`Name of ${displayName(player)}`}
              maxLength={24}
              autoCorrect={false}
              returnKeyType="done"
            />
            <Text style={styles.points} accessibilityLabel={`${player.points} points`}>
              {player.points}
            </Text>
          </View>
        ))}
      </View>
      <Text style={styles.note}>
        Tap a name to change it.
        {game.type === 'tacta' &&
          ` Score taken from the ${game.counted === 'board' && game.board ? 'rebuilt board' : 'photo'}.`}
      </Text>
      <Button title="Share picture" primary disabled={busy} onPress={() => run(sharePicture)} />
      {game.type === 'tacta' && (
        <Button title="Report a wrong score" disabled={busy} onPress={() => confirmReport(game)} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { padding: 16, gap: 14, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: theme.bg, padding: 8, gap: 10 },
  headline: { color: theme.text, fontSize: 32, fontWeight: '700' },
  date: { color: theme.muted, fontSize: 15, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    backgroundColor: theme.panel,
  },
  place: { color: theme.muted, fontSize: 18, fontWeight: '700', width: 20, textAlign: 'center' },
  name: { flex: 1, minHeight: 44, color: theme.text, fontSize: 19, fontWeight: '700' },
  points: { color: theme.text, fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  note: { color: theme.muted, fontSize: 14, lineHeight: 19 },
});
