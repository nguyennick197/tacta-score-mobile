import { Image } from 'expo-image';
import { memo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Analysis } from '@/lib/analyzePhoto';
import { CARD, theme } from '@/lib/theme';
import type { Dot } from '@/lib/vision/detectDots';

const MAX_ZOOM = 10;
export const LOW_CONFIDENCE = 0.7;

interface Props {
  photo: Analysis;
  dots: Dot[];
  /** Tap position in photo pixels, and how many photo pixels one point covers. */
  onTap: (x: number, y: number, pixelsPerPoint: number) => void;
}

/** The photo with its detected dots. Pinch to zoom, drag to pan, tap to edit. */
export function BoardPhoto({ photo, dots, onTap }: Props) {
  const [box, setBox] = useState({ width: 0, height: 0 });
  const zoom = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const start = useSharedValue({ zoom: 1, tx: 0, ty: 0, fx: 0, fy: 0 });

  const fit = box.width ? Math.min(box.width / photo.width, box.height / photo.height) : 0;
  const w = photo.width * fit;
  const h = photo.height * fit;

  const clampPan = () => {
    'worklet';
    const mx = Math.max(0, (w * zoom.value - box.width) / 2);
    const my = Math.max(0, (h * zoom.value - box.height) / 2);
    tx.value = Math.min(mx, Math.max(-mx, tx.value));
    ty.value = Math.min(my, Math.max(-my, ty.value));
  };

  const pinch = Gesture.Pinch()
    .onStart((e) => {
      start.value = {
        zoom: zoom.value,
        tx: tx.value,
        ty: ty.value,
        fx: e.focalX - box.width / 2,
        fy: e.focalY - box.height / 2,
      };
    })
    .onUpdate((e) => {
      const s = start.value;
      zoom.value = Math.min(MAX_ZOOM, Math.max(1, s.zoom * e.scale));
      // Keep the point under the fingers still.
      const k = zoom.value / s.zoom;
      tx.value = s.fx - (s.fx - s.tx) * k;
      ty.value = s.fy - (s.fy - s.ty) * k;
      clampPan();
    });

  const pan = Gesture.Pan()
    .maxPointers(1)
    .onChange((e) => {
      tx.value += e.changeX;
      ty.value += e.changeY;
      clampPan();
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd((e) => {
      const next = zoom.value > 1.5 ? 1 : 4;
      const mx = Math.max(0, (w * next - box.width) / 2);
      const my = Math.max(0, (h * next - box.height) / 2);
      const k = next / zoom.value;
      const fx = e.x - box.width / 2;
      const fy = e.y - box.height / 2;
      tx.value = withTiming(Math.min(mx, Math.max(-mx, fx - (fx - tx.value) * k)));
      ty.value = withTiming(Math.min(my, Math.max(-my, fy - (fy - ty.value) * k)));
      zoom.value = withTiming(next);
    });

  const tap = Gesture.Tap().onEnd((e) => {
    if (!fit) return;
    const k = zoom.value * fit;
    scheduleOnRN(
      onTap,
      (e.x - box.width / 2 - tx.value) / k + photo.width / 2,
      (e.y - box.height / 2 - ty.value) / k + photo.height / 2,
      1 / k,
    );
  });

  const transform = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: zoom.value }],
  }));

  return (
    <GestureDetector
      gesture={Gesture.Race(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, tap))}>
      <View
        style={styles.box}
        onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <Animated.View style={[{ width: w, height: h }, transform]}>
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
  const unsure = dot.confidence < LOW_CONFIDENCE;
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
        borderColor: unsure ? theme.warn : CARD[dot.color].mark,
      }}
    />
  );
});

const styles = StyleSheet.create({
  box: { flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
});
