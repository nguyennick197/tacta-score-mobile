import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { theme } from '@/lib/theme';

export interface Hint {
  text: string;
  /** Something needs the user's attention. */
  warn: boolean;
}

/** The area below the photo or board: one hint, then scores and tools. */
export function Panel({ hint, children }: { hint: Hint; children: ReactNode }) {
  return (
    <View style={styles.box}>
      <Text style={[styles.hint, hint.warn && { color: theme.warn }]}>{hint.text}</Text>
      {children}
    </View>
  );
}

/** Buttons side by side. */
export function ToolRow({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  box: {
    padding: 12,
    gap: 10,
    backgroundColor: theme.bg,
    borderTopWidth: 1,
    borderColor: theme.line,
  },
  // Always room for two lines: when the panel changes height, the photo or board
  // above it shifts under the user's finger.
  hint: { color: theme.muted, fontSize: 14, lineHeight: 19, minHeight: 38 },
  row: { flexDirection: 'row', gap: 8 },
});
