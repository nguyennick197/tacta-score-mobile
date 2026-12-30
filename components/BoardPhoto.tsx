import { Image } from 'expo-image';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useZoomPan } from '@/components/useZoomPan';
import type { Photo } from '@/lib/games/tacta';
import { CARD, stage } from '@/lib/theme';
import { isUnsureDot, type Dot } from '@/lib/vision/detectDots';

interface Props {
  photo: Photo;
  dots: readonly Dot[];
  /** Tap position in photo pixels, and how many photo pixels one point covers. */
  onTap: (x: number, y: number, pixelsPerPoint: number) => void;
}

/** The photo with its detected dots. Pinch to zoom, drag to pan, tap to edit. */
export function BoardPhoto({ photo, dots, onTap }: Props) {
  const { width, height } = photo;
  const { fit, zoom, tx, ty, panBy, withTap, onLayout } = useZoomPan({
    frame: { cx: width / 2, cy: height / 2, width, height },
    maxZoom: 10,
    doubleTapZoom: 4,
  });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onChange((e) => panBy(e.changeX, e.changeY));

  const transform = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }],
  }));

  return (
    <GestureDetector gesture={withTap(pan, onTap)}>
      <View style={styles.box} onLayout={onLayout}>
        <Animated.View style={[{ width: width * fit, height: height * fit }, transform]}>
          {/* Full resolution, so the photo stays sharp when zoomed. */}
          <Image source={{ uri: photo.uri }} style={StyleSheet.absoluteFill} allowDownscaling={false} />
          {dots.map((d) => (
            <DotMark key={`${d.x},${d.y}`} dot={d} fit={fit} radius={photo.dotRadius} />
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

const DotMark = memo(function DotMark({ dot, fit, radius }: { dot: Dot; fit: number; radius: number }) {
  const unsure = isUnsureDot(dot);
  const r = radius * (unsure ? 2.6 : 1.9) * fit;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: (dot.x + 0.5) * fit - r,
        top: (dot.y + 0.5) * fit - r,
        width: 2 * r,
        height: 2 * r,
        borderRadius: r,
        borderWidth: Math.max(0.5, radius * 0.45 * fit),
        borderColor: unsure ? stage.warn : CARD[dot.color].mark,
      }}
    />
  );
});

const styles = StyleSheet.create({
  box: { flex: 1, backgroundColor: stage.bg, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
