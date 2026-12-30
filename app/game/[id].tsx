import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BoardTab } from '@/components/BoardTab';
import { PhotoTab } from '@/components/PhotoTab';
import { Status } from '@/components/Status';
import { Text } from '@/components/Text';
import { ToolButton } from '@/components/ToolButton';
import { rebuildBoard } from '@/lib/analyzePhoto';
import { isSteep, type Board } from '@/lib/board/layout';
import { errorMessage } from '@/lib/errorMessage';
import type { TactaGame } from '@/lib/games/tacta';
import { loadGame, photoUri, updateGame } from '@/lib/games/store';
import { isEdited, latest, push, startHistory, undo, type History } from '@/lib/history';
import { theme } from '@/lib/theme';
import { scoreDots } from '@/lib/vision/colors';
import type { Dot } from '@/lib/vision/detectDots';

const tick = () => {
  // Not every device can vibrate, and nothing depends on it.
  Haptics.selectionAsync().catch(() => {});
};

export default function GameScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [game] = useState(() => loadGame(id));
  return game?.type === 'tacta' ? <Scored game={game} /> : <Status text="This game could not be found." />;
}

/** `game` is as saved when the screen opened; changes are saved as they happen. */
function Scored({ game }: { game: TactaGame }) {
  const { id } = game;
  const photo = { ...game.photo, uri: photoUri(id) };
  const [tab, setTab] = useState(game.counted);
  const [dotHistory, setDotHistory] = useState<History<readonly Dot[]>>(() => startHistory(game.dots));
  const [boardHistory, setBoardHistory] = useState<History<Board> | null>(
    () => game.board && startHistory(game.board),
  );
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const dots = latest(dotHistory);
  const board = boardHistory && latest(boardHistory);
  const dotsEdited = game.dotsEdited || isEdited(dotHistory);
  const boardEdited = game.boardEdited || (!!boardHistory && isEdited(boardHistory));
  useEffect(() => updateGame(id, { dots, dotsEdited }), [id, dots, dotsEdited]);
  useEffect(() => updateGame(id, { board, boardEdited }), [id, board, boardEdited]);
  useEffect(() => updateGame(id, { counted: tab }), [id, tab]);

  // Slower than counting dots, so it runs while the photo is being checked.
  useEffect(() => {
    if (game.board) return;
    let live = true;
    // Rounded, so that only visible progress redraws the screen.
    const onProgress = (share: number) => setProgress(Math.round(share * 20) / 20);
    rebuildBoard(photoUri(game.id), game.dots, onProgress, () => !live).then(
      (b) => live && b && setBoardHistory(startHistory(b)),
      (e) => live && setError(errorMessage(e)),
    );
    return () => {
      live = false;
    };
  }, [game]);

  // Changes apply to the newest state, not the one on screen: while the board is
  // being rebuilt, several taps can arrive before the screen is redrawn.
  const editDots = (change: (dots: readonly Dot[]) => readonly Dot[]) => {
    setDotHistory((h) => push(h, change));
    tick();
  };
  const editBoard = (change: (board: Board) => Board) => {
    setBoardHistory((h) => h && push(h, change));
    tick();
  };

  // Known once the board is rebuilt, which also measures the camera tilt.
  const steep = isSteep(board?.tilt, photo);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/results/[id]', params: { id } })}
              style={({ pressed }) => [styles.results, pressed && { opacity: 0.6 }]}>
              <Text style={styles.resultsText}>Results</Text>
            </Pressable>
          ),
        }}
      />
      <View style={styles.tabs}>
        <ToolButton title="Photo" active={tab === 'photo'} onPress={() => setTab('photo')} />
        <ToolButton title="Board" active={tab === 'board'} onPress={() => setTab('board')} />
      </View>
      {tab === 'photo' ? (
        <PhotoTab
          photo={photo}
          steep={steep}
          dots={dots}
          edited={dotsEdited}
          canUndo={isEdited(dotHistory)}
          onEdit={editDots}
          onUndo={() => setDotHistory(undo)}
        />
      ) : boardHistory && board ? (
        <BoardTab
          photo={photo}
          steep={steep}
          photoScores={scoreDots(dots)}
          board={board}
          edited={boardEdited}
          canUndo={isEdited(boardHistory)}
          onEdit={editBoard}
          onUndo={() => setBoardHistory((h) => h && undo(h))}
        />
      ) : error ? (
        <Status text={error} />
      ) : (
        <Status busy text={`Rebuilding the board… ${Math.round(progress * 100)}%`} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  results: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 12 },
  resultsText: { color: theme.text, fontSize: 17, fontWeight: '700' },
  tabs: { flexDirection: 'row', gap: 8, padding: 12 },
});
