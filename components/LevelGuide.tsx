import * as Haptics from 'expo-haptics';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { isLevel, LEVEL_WITHIN, smooth, steepness, tiltOf, type Tilt } from '@/lib/level';
import { stage } from '@/lib/theme';

const SIZE = 120;
const BUBBLE = 28;
/** Where the bubble stops at the rim, in degrees. */
const RANGE = 25;

/** A spirit level: a photo from straight above gives the most reliable score. */
export function LevelGuide() {
  const [tilt, setTilt] = useState<Tilt | null>(null);
  useEffect(() => {
    Accelerometer.setUpdateInterval(60);
    const subscription = Accelerometer.addListener((gravity) => {
      setTilt((previous) => smooth(previous, tiltOf(gravity)));
    });
    return () => subscription.remove();
  }, []);

  const level = tilt !== null && isLevel(tilt);
  useEffect(() => {
    if (level) Haptics.selectionAsync().catch(() => {});
  }, [level]);

  // No sensor, as in a simulator.
  if (!tilt) return null;
  const color = level ? stage.good : stage.warn;
  // Like air in water, the bubble goes to the side that is higher.
  const degreesToPoints = (SIZE - BUBBLE) / 2 / Math.max(RANGE, steepness(tilt));
  return (
    <View style={styles.guide} pointerEvents="none">
      <View style={[styles.rim, { borderColor: color }]}>
        <View style={[styles.target, { borderColor: color }]} />
        <View
          style={[
            styles.bubble,
            { backgroundColor: color },
            {
              transform: [
                { translateX: -tilt.right * degreesToPoints },
                { translateY: tilt.top * degreesToPoints },
              ],
            },
          ]}
        />
      </View>
      <Text style={[styles.text, { color }]} accessibilityLiveRegion="polite">
        {level ? 'Straight above' : 'Hold the phone flat above the table'}
      </Text>
    </View>
  );
}

const TARGET = BUBBLE + ((SIZE - BUBBLE) * LEVEL_WITHIN) / RANGE;

const styles = StyleSheet.create({
  guide: { alignItems: 'center', gap: 10 },
  rim: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B0B1066',
  },
  target: {
    position: 'absolute',
    width: TARGET,
    height: TARGET,
    borderRadius: TARGET / 2,
    borderWidth: 2,
  },
  bubble: { width: BUBBLE, height: BUBBLE, borderRadius: BUBBLE / 2 },
  text: {
    fontSize: 16,
    fontWeight: '700',
    textShadowColor: stage.bg,
    textShadowRadius: 6,
  },
});
