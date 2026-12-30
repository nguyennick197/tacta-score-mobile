import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BoardPhoto, LOW_CONFIDENCE } from '@/components/BoardPhoto';
import { ScoreRow } from '@/components/ScoreRow';
import { ToolButton } from '@/components/ToolButton';
import type { Analysis } from '@/lib/analyzePhoto';
import { panel, theme } from '@/lib/theme';
import { TACTA_COLORS, type TactaColor } from '@/lib/vision/colors';
import { scoreDots, type Dot } from '@/lib/vision/detectDots';

interface Props {
  photo: Analysis;
  /** The photo was taken at an angle. */
  steep: boolean;
  /** Every edit is a new entry, so undo is just dropping the last one. */
  history: Dot[][];
  setHistory: (history: Dot[][]) => void;
}

/** Dots counted straight from the photo. */
export function PhotoTab({ photo, steep, history, setHistory }: Props) {
  const dots = history[history.length - 1];
  const scores = scoreDots(dots);
  const [brush, setBrush] = useState<TactaColor>(() => {
    const best = Math.max(...Object.values(scores));
    return TACTA_COLORS.find((c) => scores[c] === best) ?? 'blue';
  });
  const unsure = dots.filter((d) => d.confidence < LOW_CONFIDENCE).length;

  const onTap = (x: number, y: number, pixelsPerPoint: number) => {
    if (x < 0 || y < 0 || x >= photo.width || y >= photo.height) return;
    // Finger-sized target, but never so wide that it reaches the next dot.
    const reach = Math.max(photo.dotRadius * 1.5, Math.min(22 * pixelsPerPoint, photo.dotRadius * 3));
    let hit: Dot | null = null;
    let nearest = reach;
    for (const d of dots) {
      const dist = Math.hypot(d.x - x, d.y - y);
      if (dist <= nearest) {
        nearest = dist;
        hit = d;
      }
    }
    const next = hit
      ? dots.filter((d) => d !== hit)
      : [...dots, { x, y, r: photo.dotRadius, color: brush, confidence: 1 }];
    setHistory([...history, next]);
    Haptics.selectionAsync().catch(() => {});
  };

  let hint = 'Tap a dot to remove it. Tap a missed dot to add it in the selected color.';
  let warn = true;
  if (dots.length === 0 && history.length === 1)
    hint = 'No dots found. Try a closer, sharper photo taken from above.';
  else if (photo.tooSmall) hint = 'The dots are very small in this photo. Check the count, or retake it closer.';
  else if (steep && history.length === 1)
    hint = 'Taken at a steep angle, so dots may be missed. For the best count, retake it from straight above.';
  else if (unsure > 0) hint = `Check the ${unsure === 1 ? 'dot' : `${unsure} dots`} circled in yellow. Tap to remove.`;
  else warn = false;

  return (
    <>
      <BoardPhoto photo={photo} dots={dots} onTap={onTap} />
      <View style={panel.box}>
        <Text style={[panel.hint, warn && { color: theme.warn }]}>{hint}</Text>
        <ScoreRow scores={scores} selected={brush} onSelect={setBrush} />
        <View style={styles.tools}>
          <ToolButton
            title="Undo"
            disabled={history.length < 2}
            onPress={() => setHistory(history.slice(0, -1))}
          />
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({ tools: { flexDirection: 'row', gap: 8 } });
