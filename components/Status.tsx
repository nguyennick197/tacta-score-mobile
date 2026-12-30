import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Text } from '@/components/Text';
import { theme } from '@/lib/theme';

/** Fills the screen while there is nothing else to show: a wait, an error or an empty list. */
export function Status({ text, busy, children }: { text: string; busy?: boolean; children?: ReactNode }) {
  return (
    <View style={styles.center}>
      {busy && <ActivityIndicator size="large" color={theme.text} />}
      <Text style={styles.text}>{text}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 24 },
  text: { color: theme.text, fontSize: 17, lineHeight: 24, textAlign: 'center' },
});
