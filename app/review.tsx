import { useLocalSearchParams, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BoardTab } from '@/components/BoardTab';
import { Button } from '@/components/Button';
import { PhotoTab } from '@/components/PhotoTab';
import { ToolButton } from '@/components/ToolButton';
import { analyzePhoto, rebuildBoard, type Analysis } from '@/lib/analyzePhoto';
import { isSteep, type Board } from '@/lib/board/layout';
import { theme } from '@/lib/theme';
import { scoreDots, type Dot } from '@/lib/vision/detectDots';

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function Review() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const [photo, setPhoto] = useState<Analysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    analyzePhoto(uri).then(
      (a) => live && setPhoto(a),
      (e) => live && setError(message(e)),
    );
    return () => {
      live = false;
    };
  }, [uri]);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{error}</Text>
        <Button title="Try another photo" onPress={() => router.back()} />
      </View>
    );
  }
  if (!photo) return <Busy text="Counting dots…" />;
  return <Scored photo={photo} />;
}

function Scored({ photo }: { photo: Analysis }) {
  const [tab, setTab] = useState<'photo' | 'board'>('photo');
  const [dotHistory, setDotHistory] = useState<Dot[][]>([photo.dots]);
  const [boardHistory, setBoardHistory] = useState<Board[] | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // Slower than counting dots, so it runs while the photo is being checked.
  useEffect(() => {
    let live = true;
    // Rounded, so that only visible progress redraws the screen.
    const onProgress = (share: number) => setProgress(Math.round(share * 20) / 20);
    rebuildBoard(photo, onProgress, () => !live).then(
      (b) => live && b && setBoardHistory([b]),
      (e) => live && setError(message(e)),
    );
    return () => {
      live = false;
    };
  }, [photo]);

  // Known once the board is rebuilt, which also measures the camera tilt.
  const steep = isSteep(boardHistory?.[0].tilt, photo);
  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1 }}>
      <View style={styles.tabs}>
        <ToolButton title="Photo" active={tab === 'photo'} onPress={() => setTab('photo')} />
        <ToolButton title="Board" active={tab === 'board'} onPress={() => setTab('board')} />
      </View>
      {tab === 'photo' ? (
        <PhotoTab photo={photo} steep={steep} history={dotHistory} setHistory={setDotHistory} />
      ) : boardHistory ? (
        <BoardTab
          photo={photo}
          steep={steep}
          photoScores={scoreDots(dotHistory[dotHistory.length - 1])}
          history={boardHistory}
          setHistory={setBoardHistory}
        />
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.message}>{error}</Text>
        </View>
      ) : (
        <Busy text={`Rebuilding the board… ${Math.round(progress * 100)}%`} />
      )}
    </SafeAreaView>
  );
}

function Busy({ text }: { text: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={theme.text} />
      <Text style={styles.message}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  message: { color: theme.text, fontSize: 17, textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingBottom: 10 },
});
